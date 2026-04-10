const fs = require("fs");

function updateEnvFile(filePath, updates) {
  const existingContent = fs.existsSync(filePath)
    ? fs.readFileSync(filePath, "utf8")
    : "";

  const existingLines = existingContent.split(/\r?\n/);
  const seenKeys = new Set();
  const outputLines = existingLines.map((line) => {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);

    if (!match) {
      return line;
    }

    const key = match[1];
    seenKeys.add(key);

    if (!(key in updates)) {
      return line;
    }

    return `${key}=${updates[key] ?? ""}`;
  });

  for (const [key, value] of Object.entries(updates)) {
    if (!seenKeys.has(key)) {
      outputLines.push(`${key}=${value ?? ""}`);
    }
  }

  const normalized = outputLines
    .filter((line, index, lines) => {
      return !(index === lines.length - 1 && line === "");
    })
    .join("\n");

  fs.writeFileSync(filePath, `${normalized}\n`, "utf8");
}

module.exports = {
  updateEnvFile,
};
