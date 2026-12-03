"use client";

import { useState } from "react";
import { siteUrl } from "@/lib/config";

export function ShareButton({ path, text, label = "Post on X" }: { path: string; text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const url = new URL(path, siteUrl).toString();
  const intent = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", url);
    }
  };

  return (
    <div className="share">
      <a className="button" href={intent} target="_blank" rel="noreferrer">
        {label}
      </a>
      <button type="button" className="button button-quiet" onClick={copy}>
        {copied ? "Link copied" : "Copy link"}
      </button>
    </div>
  );
}
