"use client";

import { Bike, Truck } from "lucide-react";
import { useState } from "react";
import { ChoiceGroup } from "@/components/choice-group";

export function ExampleChoice() {
  const [choice, setChoice] = useState("first");

  return (
    <ChoiceGroup
      label="A choice group"
      choices={[
        { value: "first", label: "First choice", sample: <Bike className="size-5" /> },
        { value: "second", label: "Second choice", sample: <Truck className="size-5" /> },
      ]}
      value={choice}
      onChange={setChoice}
    />
  );
}
