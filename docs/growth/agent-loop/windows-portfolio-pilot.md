# Windows portfolio pilot

This pilot extends the existing agent-loop CLI and Windows runner. It reads the portfolio backlog and active state and publishes a zero-cost receipt for OPS-002 intake. The scheduled runner performs intake only. The CLI can also run one explicitly selected Codex canary after intake. Both receipts are evidence for stages of OPS-002. Canonical completion requires separate acceptance.

Run the commands below from a reviewed PersianToolbox checkout. Set the portfolio path to the existing private checkout's portfolio-control directory and the runtime path to a dedicated directory under LOCALAPPDATA. Use NTFS for atomic receipt publication. Keep runtime files outside both Git checkouts. Only the owner or a trusted local operator should have write access to these directories.

```powershell
pnpm exec tsx scripts/growth/agent-loop/index.ts portfolio doctor $PortfolioPath $RuntimePath
pnpm exec tsx scripts/growth/agent-loop/index.ts portfolio run $PortfolioPath $RuntimePath
pnpm exec tsx scripts/growth/agent-loop/index.ts portfolio daily $PortfolioPath $RuntimePath
pwsh -NoProfile -File scripts/growth/windows/Register-CodexMissionSupervisor.ps1 -PortfolioPath $PortfolioPath -RuntimePath $RuntimePath -WhatIf
```

Other CLI actions are queue, providers, budget, approvals, weekly, poll, pause, resume, stop, emergency-stop and clear-emergency. Poll has a five-minute bound and runs only local intake. Pause and stop are observed between cycles. Emergency-stop prevents later cycles until clear-emergency is followed by resume. The current read-only validation requires no child-agent cancellation. Do not use a receipt as authority to execute a provider or alter the canonical mission state.

For a bounded operator-run canary, set `$CodexExe` to the trusted installed Codex executable's absolute path. After successful intake, run:

```powershell
pnpm exec tsx scripts/growth/agent-loop/index.ts portfolio worker-run $PortfolioPath $RuntimePath $CodexExe
```

The canary sends three synthetic calendar examples via an existing ChatGPT sign-in. The CLI forces ChatGPT authentication, restricts the environment, disables shell and web tools, and runs with the Codex read-only sandbox. The worker stage uses one durable claim per runtime. `WORKER_VERIFIED` means the structured response passed the arithmetic validation and the queue accepted its receipt. `NEEDS_RECONCILIATION` means a claim exists without an accepted receipt. A subsequent `worker-run` can publish an existing verified checkpoint after resume if the canonical task still matches the claim. That path does not invoke the model. Preserve claims without checkpoints for review because the request may already have consumed subscription quota. Use the same runtime to preserve duplicate protection. Emergency stop requests cancellation and prevents further dispatch until explicitly cleared. OS-level worker confinement and scheduled model execution remain acceptance items.

For an operator-run bounded pass across both allowlisted missions, use the reviewed PersianToolbox checkout and the full base and head commit IDs for the reviewed PDF pull request:

```powershell
pwsh -NoProfile -File scripts/growth/windows/Invoke-CodexMissionSupervisor.ps1 -PortfolioPath $PortfolioPath -RuntimePath $RuntimePath -PilotCodexExe $CodexExe -PdfBaseSha $PdfBaseSha -PdfHeadSha $PdfHeadSha
```

The pass processes allowlisted stages in the portfolio's preferred order and includes the status of each item in its result. An item waiting for owner approval or reconciliation does not prevent independent work. The runner refreshes the control state, eligibility, claims and dependencies before each stage. `PDF_DIFF_VERIFIED` means both commit objects exist and the local Git diff passed `git diff --check`. The pass records a receipt for that task fingerprint and commit pair. Product tests, hosted CI, mobile acceptance and release have their own evidence.

Before starting Node, the Windows launcher attaches itself to a Job Object that terminates descendants on abrupt supervisor exit. It reads back the configured limits of 32 active processes, 1 GiB committed memory per process and 2 GiB for the job. Launch is rejected if setup or read-back fails. Run `pwsh -NoProfile -File scripts/growth/windows/Test-CodexSupervisorJob.ps1` to verify abrupt-exit cleanup with fixture processes. Filesystem, provider credentials and network boundaries require separate acceptance.

The launcher watches a heartbeat written by the portfolio CLI event loop. The watchdog returns code 124 after 25 seconds without a first heartbeat, 35 seconds without another heartbeat, or the attempt deadline. A local intake cycle gets one retry after code 124 within a 110-second overall budget. The first attempt has a 60-second ceiling. Before retry, the launcher checks that the previous process exited, Windows reports only the launcher remaining in its job, and the runtime is still running. The second process reads the same durable receipts. The model pilot gets a single attempt. The installer also requests Scheduler restarts, but two temporary tasks on the pilot host showed no restart within the observation window. Recovery after complete launcher loss or reboot still requires acceptance.

The explicit `-SchedulerCanary` switch selects a separate scheduled contract fixture. The current fixture covers reversed dates, Gregorian leap-year rules and a year boundary. Previous claims remain visible in portfolio status. The switch treats a missing worker or PDF receipt as a failed pilot exit. The fixture can be exercised through a temporary triggerless task with a limited interactive principal. The permanent installer does not pass this switch. Local failure diagnostics contain only protocol counters and a file-agreement flag. Evidence validation accepts the finite reconnect sequence documented in the Codex 0.153.4 source when HTTPS fallback, a successful completed turn, matching artifact and independent acceptance all follow. Unknown errors or tool events still reject the result.

After acceptance, the installer takes OwnerApproved, saves the previous scheduler XML if present and registers the reviewed runner disabled. Preview does not write. Restore uses the saved XML and may reinstate the prior trigger and enabled state. The installer does not alter the power plan. Before enabling, verify the registration applies to the intended interactive identity and review end-to-end isolation and restart behavior. Scheduled model dispatch, headless sign-in, verified power handling, charge enforcement for paid providers and actual reboot acceptance are outside this pilot.

The shared pilot allowance is one Codex ChatGPT attempt per UTC day in the configured runtime directory. The CLI reserves the attempt before starting the process. Earlier claims count for their original day, and an interrupted attempt still consumes its reservation. An exhausted allowance returns `QUOTA_WAIT` while independent local work can continue. The `budget` action reports the remaining attempt count. Use a single managed runtime for a shared allowance. The cap measures dispatch attempts. ChatGPT subscription usage and billing are separate.

`daily` reports the current UTC day. `weekly` reports the current UTC day and the preceding six days. Both include the current owner approval queue, accepted Codex and PDF receipts within the window, and token totals from accepted worker receipts. Subscription billing remains unknown. Review report output before writing it to the private portfolio repository.
