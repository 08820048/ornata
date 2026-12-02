"use client";

import Image from "next/image";
import { ShieldCheck } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { AppDemo } from "./AppDemo";
import { DownloadButton, WindowsLogo } from "./ui/download-button";
import { ButtonLink } from "./ui/button";
import { track } from "@/lib/analytics";
import { EXE, VERSION, WINDOWS_VERSION } from "@/lib/config";
import { EASE_OUT } from "@/lib/ease";
import { useCopy } from "@/lib/locale";
import { cn } from "@/lib/utils";


export function Hero() {
  const reduce = useReducedMotion();
  const copy = useCopy().hero;
  const rise = (delay: number) =>
    reduce
      ? { initial: false as const }
      : {
          initial: { opacity: 0, y: 16, filter: "blur(5px)" },
          animate: { opacity: 1, y: 0, filter: "blur(0px)" },
          transition: { duration: 0.55, ease: EASE_OUT, delay },
        };

  return (
    <section className="bg-paper pt-24 sm:pt-28">
      <div className="w-full overflow-hidden">
        <div className="border-b border-border">
          <div className="band relative overflow-hidden py-14 sm:py-20 lg:py-24">
            <Image
              src="/ornata-watermark.png"
              alt=""
              width={420}
              height={420}
              priority
              aria-hidden="true"
              // Against the content column's right edge, as when the page had a frame.
              style={{ right: "max(-5rem, calc((100% - 1440px) / 2))" }}
              className="pointer-events-none absolute top-1/2 w-[260px] -translate-y-1/2 opacity-[0.055] sm:w-[360px] lg:w-[420px]"
            />

            <motion.div {...rise(0)} className="flex flex-wrap items-center gap-x-2 gap-y-2">
              <span className="size-1.5 rounded-full bg-foreground" />
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                {copy.badge}
              </span>
              <span aria-hidden="true" className="mx-2 hidden h-px w-6 bg-border sm:block" />
              <span className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-faint sm:inline">
                {copy.aside.join(" · ")}
              </span>
            </motion.div>

            <div className="relative mt-8 grid items-end gap-10 xl:grid-cols-[minmax(0,1fr)_380px]">
              <motion.h1
                {...rise(0.06)}
                className="max-w-[860px] text-balance font-serif text-[54px] font-normal leading-[0.92] tracking-[-0.045em] text-foreground sm:text-[78px] lg:text-[98px]"
              >
                {copy.headline[0]}
                <br />
                {copy.headline[1]}
                <br />
                {copy.headline[2]}
              </motion.h1>

              <div className="max-w-md xl:pb-2">
                <motion.p
                  {...rise(0.13)}
                  className="text-pretty text-[16px] leading-7 text-muted-foreground sm:text-[17px]"
                >
                  {copy.body}
                </motion.p>
                <motion.div
                  {...rise(0.2)}
                  className="mt-7 flex flex-col gap-3 sm:flex-row"
                >
                  <DownloadButton className="w-full whitespace-nowrap sm:w-auto" />
                  <ButtonLink
                    href={EXE}
                    variant="secondary"
                    size="lg"
                    aria-label={copy.windowsLabel}
                    onClick={() => track("Download", { version: WINDOWS_VERSION, platform: "windows" })}
                    className="w-full whitespace-nowrap sm:w-auto"
                    meta={WINDOWS_VERSION === VERSION ? copy.windowsBeta : `${copy.windowsBeta} · ${WINDOWS_VERSION}`}
                  >
                    <WindowsLogo />
                    {copy.windowsDownload}
                  </ButtonLink>
                </motion.div>
                <motion.p
                  {...rise(0.26)}
                  className="mt-4 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.11em] text-faint"
                >
                  <ShieldCheck size={12} />
                  {copy.platform}
                </motion.p>
              </div>
            </div>
          </div>
        </div>

        <div className="paper-grid band relative border-b border-border py-12 sm:py-16 lg:py-20">
          <div className="pointer-events-none relative -mt-6 mb-6 font-mono text-[9px] uppercase tracking-[0.14em] text-faint sm:-mt-8 sm:mb-8">
            {copy.workbench}
          </div>
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 28 }}
            whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.7, ease: EASE_OUT }}
            className="mx-auto max-w-[1040px]"
          >
            <AppDemo />
          </motion.div>
        </div>

        <div className="band border-b border-border">
        <dl className="grid grid-cols-2 lg:grid-cols-4">
          {copy.facts.map(([term, detail], index) => (
            <div
              key={term}
              // The first of each row starts at the content's edge, the rest after a hairline.
              className={cn(
                "border-border py-5",
                index === 0 || index === 2 ? "pr-5 sm:pr-8" : "px-5 sm:px-8",
                index === 2 && "border-t lg:border-t-0 lg:border-l lg:pl-8",
                (index === 1 || index === 3) && "border-l",
                index === 3 && "border-t lg:border-t-0",
              )}
            >
              <dt className="font-mono text-[9px] uppercase tracking-[0.14em] text-faint">
                {term}
              </dt>
              <dd className="mt-1.5 text-[13px] font-medium text-foreground">
                {detail}
              </dd>
            </div>
          ))}
        </dl>
        </div>
      </div>
    </section>
  );
}
