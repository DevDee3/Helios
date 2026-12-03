import type { Metadata } from "next";
import { RaiseForm } from "@/components/RaiseForm";

export const metadata: Metadata = { title: "Raise a wall" };

export default function Raise() {
  return (
    <div className="raise-page">
      <h1>Raise a wall</h1>
      <p>You set the terms and take the first place. Terms cannot be changed once the wall is raised.</p>
      <RaiseForm />
    </div>
  );
}
