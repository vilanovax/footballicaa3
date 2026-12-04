import { PhoneShell } from "@/components/prototype/PhoneShell";

export default function PrototypeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PhoneShell>{children}</PhoneShell>;
}
