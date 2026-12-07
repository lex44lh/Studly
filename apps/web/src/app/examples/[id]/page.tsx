import { demoMode } from "@/lib/data-mode";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { examplePrice, serviceExamples } from "@/components/catalog/service-examples";
import { ServiceDetail } from "@/components/catalog/ServiceDetail";

export const metadata: Metadata = {
  title: "Пример услуги — STUDLY",
  robots: { index: false, follow: true },
};

export function generateStaticParams() {
  return serviceExamples.map(({ id }) => ({ id }));
}

export default async function ServiceExamplePage({ params }: { params: Promise<{ id: string }> }) {
  if (!demoMode) redirect("/search");
  const { id } = await params;
  const example = serviceExamples.find(item => item.id === id);
  if (!example) notFound();

  return <ServiceDetail example={{
    id: example.id,
    title: example.title,
    category: `${example.subject} · ${example.format}`,
    seller: example.performer,
    price: `${examplePrice.format(example.price)} ₽`,
    duration: `${example.minutes} мин.`,
    description: example.details,
    result: example.result,
  }} />;
}
