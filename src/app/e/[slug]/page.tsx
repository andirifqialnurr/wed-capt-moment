import { notFound } from "next/navigation";
import { event } from "@/lib/event";
import Home from "@/app/page";

export default async function InvitationPage({ params }: { params: Promise<{ slug: string }> }) {
  if ((await params).slug !== event.slug) notFound();
  return <Home/>;
}
