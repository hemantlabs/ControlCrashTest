# ControlCrashTest

[**Try the live test**](https://hemantlabs.github.io/ControlCrashTest/ControlCrashTest.html) · [Test results](https://github.com/hemantlabs/ControlCrashTest/actions/workflows/check.yml)

**What gets past your finance controls?** Plant 200 errors in a clean purchase book, run your set of controls and see which ones slip through, what each fix costs in false alarms and which checks add nothing.

![ControlCrashTest running the starter checklist. 63 of 200 planted errors are caught and 137 slip through.](./preview.png)

A checklist can look complete and still miss most of what it was written for. The seven-control starter checklist here catches **63 of 200** planted errors. Every bill split below the approval limit gets through.

[**Download ControlCrashTest.html**](https://github.com/hemantlabs/ControlCrashTest/releases/latest/download/ControlCrashTest.html) · [Release notes](https://github.com/hemantlabs/ControlCrashTest/releases/latest) · [Suggest a pattern or control](https://github.com/hemantlabs/ControlCrashTest/issues/new?template=feedback.yml)

## Quick start

Open the [live test](https://hemantlabs.github.io/ControlCrashTest/ControlCrashTest.html), or download the HTML file and open it offline. There is nothing to install and no account.

1. Each square is a planted error that got through. Each dot was caught. Select one to compare it with the genuine invoice.
2. Switch controls on and off, or move a threshold. The wall updates at once.
3. **Best next change** has already tried every single change for you and shows what it gains and costs.
4. **Share this set** copies a challenge link. Whoever opens it sees your score and tries to beat it.

## Worked example

Start with book 1 and the starter checklist.

| Control set | Caught | False alarms | Score |
| --- | ---: | ---: | ---: |
| Starter checklist, 7 controls | 63 | 2 | 61 |
| Everything on at default settings, 17 controls | 163 | 15 | 148 |
| Starter plus the ten best changes, 15 controls | 177 | 11 | 166 |

Two results are worth a look.

- **More controls did not win.** The tuned set catches more than all 17 at their default settings, with fewer false alarms, because its thresholds fit the book.
- **One starter control does nothing here.** Weekend posting catches none of the 200 cases and flags two genuine invoices. It may still matter for a risk this test leaves out.

Now open a slipped case under **Changed bank account**. The account paid matches the vendor file, because the file was changed too. Checking against the file cannot find that. Comparing with the vendor's earlier payments can.

## What is planted

| Pattern | Variations |
| --- | --- |
| Duplicate invoice | Same number, punctuation dropped, letter added, two digits swapped |
| Split below the limit | Two parts posted the same day, up to 3 days or up to 9 days apart |
| Wrong period | Goods received 1, 4 or 11 days after period end |
| Wrong GST | Another rate, or the right rate with the wrong amount |
| Swapped digits | In the taxable value, or in the total only |
| Billed above the order | 1.5%, 4%, 8% or 15% more |
| Changed bank account | Vendor file unchanged, or changed too |
| Look-alike vendor | Letters swapped, a letter missing, a word added |
| Self-approved bill | One name entered and approved it |
| Paid before receipt | 2, 7 or 15 days early |

These are standard examples from audit textbooks. Each case changes one thing in one copy of the book, 20 cases for each pattern.

## Write your own rule

Built-in controls are not the limit. Type a rule and it runs over all 200 cases.

```text
vendor_count = 1 and total > 20000
days(invoice_date, posted_date) > 7
po = "" and total > 40000
```

Rules are parsed by a small reader inside the page. They are never executed as code.

## Use it with your own checks

- **Test file** is one purchase book with one case of each pattern hidden in it. Import it where your real checks run, then compare with **Answers**.
- **Choose CSV** plants the errors in copies of your own invoices. The file stays on your device. A page security policy blocks outgoing connections. The columns are in **Example CSV**. Seven are required: `invoice, vendor, posted_date, taxable, rate, gst, total`. Patterns that need a missing column are left out.
- **Results for this set** lists every case, what caught it and a single change that would.

Files can hold up to 5,000 invoices and 5 MB. A flag on your own file before anything is planted may be a genuine problem, so check it.

## How it works

This is [mutation testing](https://en.wikipedia.org/wiki/Mutation_testing), which software teams use to check whether their tests notice small faults, applied to a set of finance controls.

1. A fixed seed builds 60 genuine invoices. They include awkward but correct entries such as weekly bills of equal value, rent paid ahead, two real vendors with similar names and a vendor that changed banks.
2. Each case replaces or adds an entry in its own copy of the book.
3. A case is caught when a control flags the planted entry and had not already flagged the genuine invoice behind it.
4. A false alarm is a genuine invoice flagged by any control in the set, counted once.
5. The score is cases caught minus false alarms. Par is what you reach by starting with nothing and always taking the best single change. It is not a maximum.

Amounts are whole paise. The same book number always gives the same cases, so a shared score can be reproduced.

## How it was checked

```bash
node --test test.cjs          # 20 tests, no packages to install
python3 scripts/verify.py     # a second implementation of all 17 controls
```

`verify.py` defines the controls again in Python, rebuilds the whole book for each case and compares every verdict. Five books and 42 control settings give 42,000 comparisons, and all must agree. The Node tests cover all 99 books, a small book with answers worked out by hand, 60 random control sets, damaged links and files, and a 5,000-invoice file.

## How it differs from similar projects

| Project | What it does well | What differs here |
| --- | --- | --- |
| [audit-analytics-recipes](https://github.com/UtkuFidan/audit-analytics-recipes) | SQL audit tests with precision and recall for each, on a labelled dataset | Scores the set as a whole, finds overlap between controls and tests every single change |
| [Synthetic General Ledger Fuzzer](https://github.com/Atiqul-Akash/Synthetic-General-Ledger-Fuzzer) | Large synthetic ledgers with injected anomalies and many export formats | Small, readable cases. The subject is the control set, not the data |
| [internal-audit-analytics-engine](https://github.com/harshpaswanpro/internal-audit-analytics-engine) | A synthetic payment ledger with four tests and a review game | You change the controls and see the effect at once |
| [Fraud Control Testing Framework](https://www.gov.uk/government/publications/international-public-sector-fraud-forum-guidance/fraud-control-testing-framework-fctf-01-html) | UK government guidance on testing whether controls work in practice | A desk exercise on rules. It cannot test people or process |

Checked on 31 December 2026. If you know a closer project, please [say so](https://github.com/hemantlabs/ControlCrashTest/issues/new?template=feedback.yml).

[Audit Duel](https://hemantlabs.github.io/hemantlabs/audit-duel.html) is the companion game. There a person looks for one planted error. Here the control set is on trial.

## Limitations

- The score covers these ten patterns, weighted equally, in a small fictional book. It is not a detection rate for a real business.
- It does not estimate likelihood or loss, or whether someone follows up on a flag. One false alarm costs the same as one missed error.
- The starter checklist is an illustration, not a survey of what companies use.
- It looks at one purchase book for one period. Approval workflow, system access and collusion are outside it.
- Suggestions change one built-in control at a time. A combination of changes can do better on some books.
- This is a learning and design aid. It is not audit evidence or professional advice.

## Contribute

A new pattern or control is a small change in the `engine` script of `ControlCrashTest.html`, plus its definition in `scripts/verify.py`. See the [contribution guide](./CONTRIBUTING.md). [MIT licence](./LICENSE).

All companies, vendors and amounts are fictional. Design, code and tests were developed with AI assistance (Claude).
