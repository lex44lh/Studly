"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/studly/Icon";
import styles from "@/features/demo-workspace/commerce.module.css";
import coverStyles from "./cover-editor.module.css";

const width = 1200;
const height = 400;
const formats = ["image/jpeg", "image/png", "image/webp"];

export function ServiceCoverEditor({ cover, onChange }: { cover: string | null; onChange: (cover: string | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");

  return <section className={styles.editorPhoto} aria-labelledby="service-photo-title">
    <h3 id="service-photo-title" className={styles.editorSectionTitle}>Обложка услуги</h3>
    <p className={styles.small}>Кадр 1200 × 400 px. JPEG, PNG или WebP до 5 МБ.</p>
    <input ref={input} hidden type="file" accept={formats.join(",")} onChange={event => {
      const selected = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (!selected) return;
      if (!formats.includes(selected.type) || !selected.size || selected.size > 5 * 1024 * 1024) {
        setError("Выберите JPEG, PNG или WebP размером до 5 МБ.");
        return;
      }
      setError("");
      setFile(selected);
    }} />
    <div className={styles.photoActions}>
      <button className={styles.secondary} type="button" onClick={() => input.current?.click()}><Icon name="paperclip" />Выберите файл</button>
      {cover && <button className={styles.secondary} type="button" onClick={() => onChange(null)}>Убрать фото</button>}
    </div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {file && <CropPanel file={file} onCancel={() => setFile(null)} onApply={value => {
      onChange(value);
      setFile(null);
    }} />}
    {cover && <div className={coverStyles.result}>
      <p className={styles.small} role="status">Кадр готов для предпросмотра. Сохранение обложки на сервере пока недоступно.</p>
      <a className="page-button-secondary" href={cover} download="studly-cover-1200x400.jpg">Скачать обложку</a>
    </div>}
  </section>;
}

function CropPanel({ file, onApply, onCancel }: { file: File; onApply: (value: string) => void; onCancel: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<{ file: File; value: HTMLImageElement } | null>(null);
  const [failedFile, setFailedFile] = useState<File | null>(null);
  const [zoom, setZoom] = useState(1);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);

  useEffect(() => {
    const source = new window.Image();
    const url = URL.createObjectURL(file);
    source.onload = () => setImage({ file, value: source });
    source.onerror = () => setFailedFile(file);
    source.src = url;
    return () => {
      source.onload = null;
      source.onerror = null;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const source = image?.file === file ? image.value : null;
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!source || !context) return;
    const ratio = width / height;
    const cropWidth = Math.min(source.naturalWidth, source.naturalHeight * ratio) / zoom;
    const cropHeight = cropWidth / ratio;
    const left = (source.naturalWidth - cropWidth) * x / 100;
    const top = (source.naturalHeight - cropHeight) * y / 100;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(source, left, top, cropWidth, cropHeight, 0, 0, width, height);
  }, [source, x, y, zoom]);

  return <fieldset className={coverStyles.crop}>
    <legend>Кадрирование обложки</legend>
    {failedFile === file && <p className={styles.error} role="alert">Не удалось открыть изображение. Выберите другой файл.</p>}
    {source && <>
      <canvas ref={canvas} width={width} height={height} role="img" aria-label="Кадр обложки" />
      <div className={coverStyles.controls}>
        <label>Масштаб<input type="range" min="1" max="3" step="0.05" value={zoom} onChange={event => setZoom(event.currentTarget.valueAsNumber)} /></label>
        <label>По горизонтали<input type="range" min="0" max="100" value={x} onChange={event => setX(event.currentTarget.valueAsNumber)} /></label>
        <label>По вертикали<input type="range" min="0" max="100" value={y} onChange={event => setY(event.currentTarget.valueAsNumber)} /></label>
      </div>
    </>}
    <div className={styles.photoActions}>
      <button type="button" className={styles.primary} disabled={!source} onClick={() => {
        if (canvas.current) onApply(canvas.current.toDataURL("image/jpeg", 0.9));
      }}>Применить кадр</button>
      <button type="button" className={styles.secondary} onClick={onCancel}>Отмена</button>
    </div>
  </fieldset>;
}
