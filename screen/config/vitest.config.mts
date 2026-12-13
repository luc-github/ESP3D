/*
 * Unit and component tests: `npm test` (watch: `npm run test:watch`,
 * coverage: `npm run coverage`). JSX comes from tsconfig.json, like the build.
 */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
    root: fileURLToPath(new URL("..", import.meta.url)),
    test: {
        environment: "happy-dom",
        include: ["test/**/*.test.{ts,tsx}"],
        setupFiles: ["test/setup.ts"],
        coverage: {
            provider: "v8",
            include: ["src/**/*.{ts,tsx}"],
            exclude: ["src/index.tsx"],
            reporter: ["text-summary", "text", "html", "json-summary"],
            reportsDirectory: "coverage",
        },
    },
});
