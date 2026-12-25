import { notFound } from "next/navigation";
import { event } from "@/lib/event";

export default async function EventLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  if ((await params).slug !== event.slug) notFound();
  return children;
}
