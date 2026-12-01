import type { Metadata } from "next";
import AppAR from "@/components/ar/AppAR";

export const metadata: Metadata = { title: "Holograma Virtual · teste de AR" };

export default function PaginaAR() {
  return <AppAR />;
}
