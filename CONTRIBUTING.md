# Contributing

TaskGrade welcomes focused bug fixes, policy improvements, documentation, and
classifier evaluation cases.

## Development

1. Use Node.js 20.19 or newer.
2. Run `npm install`.
3. Make changes with tests.
4. Run:

   ```sh
   npm run check
   npm test
   npm run build
   npm run pack:check
   ```

Use Conventional Commits. Keep Ollama calls mocked in the deterministic test
suite; local model evaluations are useful evidence but are not CI gates.

## Policy contributions

A policy is operational guidance, not a universal model ranking. Explain the
available model pools, evidence, intended audience, and date-sensitive
assumptions. Never add credentials, private quota data, or proprietary issue
content.
