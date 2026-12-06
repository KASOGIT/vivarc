# Infra guide

Read this file only when the change matches an infra signal of the feature or debug skill (a Dockerfile or compose file, a CI workflow such as .github/workflows, infrastructure as code such as Terraform, Pulumi, Kubernetes manifests or Helm charts, deploy configuration). Other work never reads it.

## RED (step 3)

- Infra config with no test harness is exempt work: no `test(` commit. Instead, state the acceptance check before writing: the validation command that must pass and the output it must show.
- The acceptance check is the tool's own validation or dry-run: `actionlint` for a workflow, `docker build` for a Dockerfile, `terraform validate` and `terraform plan`, `helm template` or `kubectl apply --dry-run=client` for manifests. When none is installed, a YAML parse of the changed file (Python or Ruby) is the minimum.
- A script the config runs (a deploy or build script with logic) is source code: it gets a normal RED test.

## GREEN (step 4)

- Copy the structure of the nearest existing job, stage or resource. Pin versions the file already pins the same way (action tags, base images, provider versions).
- Run the acceptance check and paste its output. Run the project's test suite too when the config changes how it runs.
- Commit as `ci(<scope>): ...` for CI files and `chore(<scope>): ...` for the rest, unless the project's convention names another type.
- Anything applied to a shared environment (`terraform apply`, a deploy, a secret or permission change, a production command) is on the escalation list: never run it, stop and ask.

## Debug

- Reproduce locally with the same command the pipeline runs, or read the failing job's log; long logs go to `debugger-analyst`.
- The fix is verified by the same acceptance check, plus the failing job's command run locally when it can be.
