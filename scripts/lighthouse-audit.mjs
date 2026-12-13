import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { verifyBuildMetadata } from "./production-check.mjs";

const origin = process.env.AUDIT_ORIGIN ?? "https://ks1ksi.io";
const expected = process.env.AUDIT_COMMIT;
const outputDir = "lighthouse-reports";

// Preserve the actual result even if a browser, extension or network proxy
// adds work. Only log origins, never resource paths or query strings.
function networkSummary(report) {
  const requests = report.audits["network-requests"].details.items;
  const pageOrigin = new URL(report.finalDisplayedUrl).origin;
  const blocking =
    report.audits["render-blocking-insight"].details?.items ?? [];
  let totalBytes = 0;
  let externalBytes = 0;
  for (const request of requests) {
    if (!/^https?:/.test(request.url)) continue;
    totalBytes += request.transferSize;
    if (new URL(request.url).origin !== pageOrigin)
      externalBytes += request.transferSize;
  }
  return {
    totalBytes,
    externalBytes,
    renderBlocking: blocking.map(({ url, totalBytes, wastedMs }) => ({
      origin: new URL(url).origin,
      bytes: totalBytes,
      wastedMs,
    })),
  };
}

async function identity() {
  const response = await fetch(
    `${origin}/build-info.json?audit=${Date.now()}`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    },
  );
  if (!response.ok)
    throw new Error(`Build identity returned ${response.status}`);
  const data = await response.json();
  if (expected) verifyBuildMetadata(data, expected);
  return data;
}

const build = await identity();
mkdirSync(outputDir, { recursive: true });
const results = [];
for (const [page, path] of [
  ["home", "/"],
  ["article", "/blog/2024---2025-회고/"],
]) {
  for (const device of ["mobile", "desktop"]) {
    for (let run = 1; run <= (device === "mobile" ? 3 : 1); run++) {
      const output = `${outputDir}/${page}-${device}-${run}.json`;
      execFileSync(
        "npx",
        [
          "--yes",
          "lighthouse@13.8.0",
          new URL(path, origin).href,
          "--chrome-flags=--headless --no-sandbox",
          "--quiet",
          "--only-categories=performance,accessibility,best-practices,seo",
          "--output=json",
          `--output-path=${output}`,
          ...(device === "desktop" ? ["--preset=desktop"] : []),
        ],
        { stdio: "inherit", timeout: 150_000 },
      );
      const report = JSON.parse(readFileSync(output, "utf8"));
      if (report.runtimeError)
        throw new Error(JSON.stringify(report.runtimeError));
      if (
        report.finalDisplayedUrl !== new URL(path, origin).href ||
        report.configSettings.formFactor !== device
      )
        throw new Error(
          `Unexpected Lighthouse target for ${page} on ${device}`,
        );
      const result = {
        page,
        device,
        run,
        url: report.finalDisplayedUrl,
        version: report.lighthouseVersion,
        fetchTime: report.fetchTime,
        network: networkSummary(report),
        scores: Object.fromEntries(
          Object.entries(report.categories).map(([name, category]) => [
            name,
            Math.round(category.score * 100),
          ]),
        ),
        metrics: Object.fromEntries(
          [
            "first-contentful-paint",
            "largest-contentful-paint",
            "speed-index",
            "total-blocking-time",
            "cumulative-layout-shift",
          ].map((name) => [name, report.audits[name].numericValue]),
        ),
      };
      results.push(result);
      console.log("LIGHTHOUSE_RESULT", JSON.stringify(result));
    }
  }
}
const finalBuild = await identity();
if (JSON.stringify(finalBuild) !== JSON.stringify(build))
  throw new Error("Deployment changed during measurement");
writeFileSync(
  `${outputDir}/summary.json`,
  JSON.stringify({ build, results }, null, 2),
);
