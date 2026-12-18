test:
	pnpm prettier --check .
	pnpm eslint .
	pnpm tsc --noEmit
	pnpm vitest run --coverage

it:
	pnpm vitest run --config vitest.it.config.ts

browsers:
	pnpm exec playwright install chromium

chat:
	pnpm chat

serve:
	pnpm serve

notes:
	pnpm notes

smoke:
	pnpm tsx src/entrypoints/main.ts $(ARGS)

.PHONY: test it browsers smoke chat serve notes
