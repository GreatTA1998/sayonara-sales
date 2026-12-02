"use client";
import { useEffect } from "react";
import AppNav from "@/components/app-nav";
import { applyLangDom, t, useLang } from "@/lib/lang";
import { CANON_LINE } from "@/lib/sale";

function noticeWithLine(text: string, href: string) {
  const i = text.indexOf("{line}");
  if (i < 0) return text;
  const link = href
    ? <a href={href} target="_blank" rel="noopener noreferrer">LINE</a>
    : "LINE";
  return <>{text.slice(0, i)}{link}{text.slice(i + 6)}</>;
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const lang = useLang();
  useEffect(() => { applyLangDom(lang); }, [lang]);
  return (
    <>
      <p className="site-notice" role="status">{noticeWithLine(t("notice.jimoty", lang), CANON_LINE)}</p>
      <AppNav />
      {children}
    </>
  );
}
