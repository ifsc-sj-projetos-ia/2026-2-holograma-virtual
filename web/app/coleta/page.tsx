import type { Metadata } from "next";
import AppColeta from "@/components/AppColeta";

export const metadata: Metadata = { title: "Holograma Virtual · Coleta de gestos" };

export default function PaginaColeta() {
  return <AppColeta />;
}
