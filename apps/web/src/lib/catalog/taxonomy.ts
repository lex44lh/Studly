import type { IconName } from "@/components/studly/Icon";

export const subjects = [
  "Математика",
  "Физика",
  "Программирование",
  "Инженерная графика",
  "Механика",
  "Сопротивление материалов",
  "Электротехника",
  "Химия",
  "Биология",
  "Органическая химия",
  "Биохимия",
  "Генетика",
  "Молекулярная биология",
  "Микробиология",
  "Экология",
  "Экономика",
  "Финансы",
  "Менеджмент",
  "Право",
  "История",
  "Философия",
  "Социология",
  "Психология",
  "Иностранные языки",
  "Прочие",
] as const;

export const helpTypes = [
  "Помощь с заданиями",
  "Подготовка к экзаменам",
  "Консультации по курсовым",
  "Репетиторство",
  "Рефераты и презентации",
] as const;

export type Subject = (typeof subjects)[number];
export type HelpType = (typeof helpTypes)[number];

export const startingSubjects = [
  { subject: "Математика", icon: "book" },
  { subject: "Программирование", icon: "code" },
  { subject: "Инженерная графика", icon: "grid" },
] as const satisfies readonly { subject: Subject; icon: IconName }[];

// Live catalog and service editor share the same choice list.
export const catalogSubjects = [
  "Математика", "Физика", "Инженерная графика", "Программирование",
  "Сопротивление материалов", "Иностранные языки", "Химия", "Биология", "Прочее",
] as const;
