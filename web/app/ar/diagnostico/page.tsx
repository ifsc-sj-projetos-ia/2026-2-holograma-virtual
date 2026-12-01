import type { Metadata } from "next";
import AppDiagnosticoAR from "@/components/ar/AppDiagnosticoAR";

export const metadata: Metadata = { title: "Holograma Virtual · diagnóstico de AR" };

export default function PaginaDiagnosticoAR() {
  return <AppDiagnosticoAR />;
}
