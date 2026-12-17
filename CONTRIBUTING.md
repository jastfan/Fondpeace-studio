# Contributing

:+1::tada: First off, thanks for taking the time to contribute! :tada::+1:

#### Table Of Contents

- [Code of Conduct](#code-of-conduct)
- [Use of AI](#use-of-ai)
- [Reporting Bugs](#reporting-bugs)
   - [Before Submitting an Issue](#before-submitting-an-issue)
- [Making Changes](#making-changes)
   - [Building FondPeace Studio](#building-fondpeace-studio)
   - [Creating Pull Request](#creating-pull-request)
   - [Updating patches](#updating-patches)
   - [Add a new patch](#add-a-new-patch)

## Code of Conduct

This project and everyone participating in it is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). By participating, you are expected to uphold this code.

## Use of AI

We welcome use of AI tools to help draft discussions, issues, or code, but please follow these rules:

- Use AI tools responsibly and disclose their use.
- Ensure all content passes a human review for authenticity and quality.
- Be concise. Do not write verbose discussions, issues or PR.

Discussions, issues or PR that consist solely of unvetted AI outputs may be closed at the maintainer's discretion.

## Reporting Bugs

### Before Submitting an Issue

Before creating bug reports, please check existing issues and [the Troubleshooting page](./docs/troubleshooting.md) as you might find out that you don't need to create one.
When you are creating a bug report, please include as many details as possible and reproduction steps inside FondPeace Studio.

## Making Changes

If you want to make changes, please read [the Build page](./docs/howto-build.md).

### Building FondPeace Studio

To build FondPeace Studio, please follow the commands found in [`docs/howto-build.md`](./docs/howto-build.md).

### Creating Pull Request

Before opening a Pull Request, make sure your changes are focused. Open the PR against the active integration branch (`master`).

In the description, briefly explain what changed and why, and link any related issue. Disclose any AI assistance, and review the PR yourself to ensure the changes are accurate and ready for review.

### Updating patches

If you want to update the existing patches, please follow the section [`Patch Update Process - Semi-Automated`](./docs/howto-build.md#patch-update-process-semiauto).

### Add a new patch

- first, set up the FondPeace Studio build tree per `./docs/howto-build.md`
- then use the command `./dev/patch.sh <your patch name>`, to initiate a new patch
- when the script pauses at `Press any key when the conflict have been resolved...`, open the `vscode` directory in **FondPeace Studio**
- run `npm run watch`
- run `./script/code.sh`
- make your changes
- press any key to continue the script `patch.sh`
