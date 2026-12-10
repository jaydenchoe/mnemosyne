import { copyFile, mkdir, writeFile } from "node:fs/promises";

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
if (Boolean(url) !== Boolean(anonKey)) {
  throw new Error("Set both SUPABASE_URL and SUPABASE_ANON_KEY, or edit config.js.");
}

await mkdir(new URL("./dist/img/", import.meta.url), { recursive: true });
for (const file of ["muse.jpg", "dots.jpg", "dots-avatar.jpg", "duet.jpg"]) {
  await copyFile(new URL(`img/${file}`, import.meta.url), new URL(`./dist/img/${file}`, import.meta.url));
}
for (const file of ["index.html", "styles.css", "app.js", "config.js"]) {
  await copyFile(new URL(file, import.meta.url), new URL(`./dist/${file}`, import.meta.url));
}
if (url && anonKey) {
  await writeFile(
    new URL("./dist/config.js", import.meta.url),
    `export const SUPABASE_URL = ${JSON.stringify(url)};\nexport const SUPABASE_ANON_KEY = ${JSON.stringify(anonKey)};\n`,
  );
}
