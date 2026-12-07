"use client";

import { useId, useState } from "react";
import cities from "./location-data/cities.json";
import universities from "./location-data/universities.json";
import styles from "@/features/demo-workspace/account.module.css";

const normalize = (value: string) => value.trim().toLocaleLowerCase("ru").replaceAll("ё", "е");
const abbreviate = (name: string) => name.split(/[^а-яё]+/iu).filter(word => word.length > 2).map(word => word[0]).join("");
const directory: Record<string, string[]> = universities;
const cityAliases: Record<string, string> = { "Санкт-Петербург": "питер спб", Москва: "мск", Екатеринбург: "екб" };
const universityAliases: [string, string][] = [
  ["баумана", "мгту бауманка"],
  ["ломоносова", "мгу"],
  ["высшая школа экономики", "вшэ ниу"],
  ["казанский (приволжский)", "кфу"],
  ["уральский федеральный", "урфу"],
  ["санкт-петербургский государственный университет", "спбгу"],
];
const cityOptions = cities.map(name => ({ name, aliases: cityAliases[name] }));
const allUniversities = Object.values(directory).flat();
const optionsFor = (values: string[]) => [...new Set(values)].map(name => ({
  name,
  aliases: [abbreviate(name), ...universityAliases.filter(([term]) => normalize(name).includes(term)).map(([, alias]) => alias)].join(" "),
}));
const universitiesByCity = new Map(Object.entries(directory).map(([city, values]) => [normalize(city), optionsFor(values)]));
const allUniversityOptions = optionsFor(allUniversities);

type Option = { name: string; aliases?: string };

function DirectoryField({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const matches = query === null ? [] : options.filter(option =>
    normalize(query).split(/\s+/).every(word => normalize(`${option.name} ${option.aliases ?? ""}`).includes(word)));
  const expanded = query !== null && matches.length > 0;
  function select(index: number) {
    onChange(matches[index].name);
    setQuery(null);
    setActive(-1);
  }
  return <div className={`${styles.field} ${styles.directoryField}`}>
    <label htmlFor={id}>{label}</label>
    <input id={id} role="combobox" aria-controls={`${id}-options`} aria-expanded={expanded}
      aria-autocomplete="list" aria-activedescendant={expanded && active >= 0 ? `${id}-option-${active}` : undefined}
      autoComplete="off" maxLength={255} value={value}
      onFocus={() => setQuery("")} onClick={() => { if (query === null) setQuery(""); }}
      onBlur={() => { setQuery(null); setActive(-1); }}
      onChange={event => { onChange(event.target.value); setQuery(event.target.value); setActive(-1); }}
      onKeyDown={event => {
        if (event.key === "Escape" && query !== null) {
          event.preventDefault(); setQuery(null); setActive(-1);
        } else if (event.key === "Enter" && expanded && active >= 0) {
          event.preventDefault(); select(active);
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          if (query === null && options.length > 0) {
            event.preventDefault(); setQuery(""); setActive(0);
          } else if (expanded) {
            event.preventDefault();
            const next = event.key === "ArrowDown" ? Math.min(active + 1, matches.length - 1) : Math.max(active - 1, 0);
            setActive(next);
            document.getElementById(`${id}-option-${next}`)?.scrollIntoView({ block: "nearest" });
          }
        }
      }} />
    <ul className={styles.directoryOptions} id={`${id}-options`} role="listbox" aria-label={label} hidden={!expanded}>
      {matches.map(({ name }, index) =>
        <li id={`${id}-option-${index}`} role="option" aria-selected={index === active} key={name}
          onMouseDown={event => event.preventDefault()} onClick={() => select(index)}>{name}</li>)}
    </ul>
  </div>;
}

export function ProfileLocationFields({ city, university, onEdit }: {
  city: string;
  university: string;
  onEdit: (field: "city" | "university", value: string) => void;
}) {
  const options = universitiesByCity.get(normalize(city)) ?? (city.trim() ? [] : allUniversityOptions);
  return <div className={styles.fieldColumns}>
    <DirectoryField label="Город" value={city} options={cityOptions} onChange={value => onEdit("city", value)} />
    <DirectoryField label="Университет" value={university} options={options} onChange={value => onEdit("university", value)} />
  </div>;
}
