import { demoMode } from "@/lib/data-mode";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { ServiceExamples } from "@/components/catalog/ServiceExamples";

export const metadata: Metadata = {
  title: "Примеры услуг — STUDLY",
  robots: { index: false, follow: true },
};

export default async function ServiceExamplesPage({ searchParams }: { searchParams: Promise<{ subject?: string | string[] }> }) {
  if (!demoMode) redirect("/search");
  const { subject } = await searchParams;
  const initialSubject = typeof subject === "string" ? subject : "";
  return (
    <div className="campus-page">
      <header className="page-heading"><h1>Примеры услуг</h1></header>
      <ServiceExamples key={initialSubject} initialSubject={initialSubject} />
      <nav className="page-actions" aria-label="Разделы каталога">
        <Link href="/search" className="page-button-secondary">Перейти в каталог</Link>
      </nav>
    </div>
  );
}
