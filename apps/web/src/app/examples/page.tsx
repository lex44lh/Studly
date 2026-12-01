import Link from "next/link";
import { ServiceExamples } from "@/components/catalog/ServiceExamples";

export default function ServiceExamplesPage() {
  return (
    <div className="campus-page">
      <h1 className="page-heading">Как выглядят предложения на STUDLY</h1>
      <p className="page-muted">Профили вымышленные, цены приведены для примера.</p>
      <ServiceExamples />
      <nav className="page-actions" aria-label="Разделы каталога">
        <Link href="/search" className="page-button-secondary">Перейти в каталог</Link>
        <Link href="/support" className="page-button-secondary">Контакты и реквизиты</Link>
      </nav>
    </div>
  );
}
