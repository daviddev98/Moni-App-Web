import { redirect } from "next/navigation";

export default function TarjetasPage() {
  redirect("/cuentas?tab=tarjetas");
}
