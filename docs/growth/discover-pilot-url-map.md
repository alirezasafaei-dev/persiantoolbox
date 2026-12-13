# Discover pilot URL mapping

The source URLs returned HTTP 200 with self-referencing canonicals on 2026-12-12. Search index status, clicks and impressions are unknown for these URLs.

| Source                                                   | Candidate destination                           | Decision                                                                                                         |
| -------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| https://llm.persiantoolbox.ir/guides/api-key-security/   | https://persiantoolbox.ir/blog/api-key-security | Equivalent API key protection guide. Test a direct redirect on an isolated host after verifying the destination. |
| https://alirezasafaeisystems.ir/discover/qwen            | https://persiantoolbox.ir/ai#qwen               | Reference link for the matching tool card. Keep the existing detailed page.                                      |
| https://alirezasafaeisystems.ir/discover/vibe-by-mistral | https://persiantoolbox.ir/ai#mistral-vibe       | Reference link for the matching tool card. Keep the existing detailed page.                                      |
| https://alirezasafaeisystems.ir/discover/capcut          | https://persiantoolbox.ir/ai#capcut             | Reference link for the matching tool card. Keep the existing detailed page.                                      |

Before turning on the guide redirect, verify a 200 response, a self-referencing canonical, crawl directives, sitemap membership, and the complete guide at the destination. Keep the source guide and source host available. To roll back the redirect, remove the exact rule and verify the source guide returns 200 with its original canonical. Live routing requires owner acceptance and a separate change.

## Free LLM API selection guide

The Persian technical guide is a candidate for an exact-path redirect after destination acceptance. The trial request, quota sizing, Persian output tests and provider replacement steps carry over its developer workflow.

| Source                                                   | Candidate destination                       | Decision                                                                                        |
| -------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| https://llm.persiantoolbox.ir/guides/free-llm-api/       | https://persiantoolbox.ir/blog/free-llm-api | Draft destination. Rehearse both source spellings as a single hop, preserving the query string. |
| https://llm.persiantoolbox.ir/guides/free-ai-api/        |                                             | Keep the general guide at its own URL.                                                          |
| https://llm.persiantoolbox.ir/guides/en/en-free-llm-api/ |                                             | Keep the English guide at its own URL.                                                          |

For a rollback, remove only the technical guide's exact redirect rules. Verify that the slash URL serves the original substantially complete guide with its self-canonical, and that the no-slash variant returns to the original slash URL. Recheck the other language and guide paths and the existing pilot mappings.
