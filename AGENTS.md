# Dependency compatibility

- Keep the TanStack Start, Router, and router plugin versions pinned to a verified compatible set while Vite remains on its existing major; this prevents npm from resolving a Start release that requires a newer Vite major.
- Keep workspace framing and navigation shared through the root auth provider; this prevents duplicate subscriptions and gives public tools the same signed-in sidebar.
- Share workspace query options between loaders and views, and invalidate them after mutations; this keeps dashboard, reports, and profile settings consistent.
- Render saved analysis results as structured data rather than HTML; this preserves readable reports without trusting model-generated markup.
- Brand logo: render via src/components/brand/Logo.tsx (inline SVG using theme tokens); master SVGs live in public/brand and favicons are rasterised from them.
- Add database changes only as new files in `supabase/migrations`; this keeps one ordered history that the database tests can replay.
- Call the AI only through `src/lib/ai/client.server.ts`, after `consumeQuota`, with a schema; this keeps limits, retries and validation in one place, so a failed answer is never saved or scored.
- Pass generated career documents through `src/lib/ai/grounding.ts` before saving; this removes facts the user did not supply.
- Put code for one tool in `src/features/<tool>/` (views, `*.functions.ts` server functions, `*.server.ts` helpers), and only code shared by several features in `src/lib` or `src/components`; this keeps each tool in one place.
- Throw `UserError` for messages users should read; `src/start.ts` replaces every other error with a generic one, which keeps internals out of the browser.
- Keep new inline scripts out of pages; production sends a Content-Security-Policy that allows only scripts with the request's nonce.
