# <img src="./mark.svg" width="36" height="36" alt=""> Arcfolio

A contract workspace for people who need to know what's due, who owns it, and whether anyone has followed up.

**[Open Arcfolio ↗](https://hq996-max.github.io/arcfolio/)** · [Download 20 sample contracts](https://hq996-max.github.io/arcfolio/sample-contracts.xlsx) · [Hudson Luo](https://github.com/hq996-max)

[![Arcfolio showing an active design contract, its reminder timeline, and the person responsible](./overview.jpg)](https://hq996-max.github.io/arcfolio/)

## Design notes

I wanted the next follow-up to be visible without opening the contract file. The timeline puts the agreement period, today's date, and scheduled reminders on one scale. Selecting a reminder takes you to its message. The owner and payment terms stay close at hand.

## Try it

The interface is in Simplified Chinese. On first use, Arcfolio creates eight contracts in the main list and one in the archive with dates relative to your visit.

- **临期** filters the library to contracts ending in the next seven days.
- **业务总览** compares schedules across contracts. **统计看板** shows reminder activity and delivery status.
- **导入 / 导出** previews Excel and CSV rows before saving. Import the sample workbook twice to see how duplicate contract numbers are handled.

## Run locally

Download the repository, extract it, and open `index.html` in a current browser. Keep the files together. The app uses plain HTML, CSS, and JavaScript. No build step or account is required.

This is a prototype for fictional data only. Records stay in the current browser's local storage and attachments use IndexedDB. SMS activity is simulated. Replies are recorded manually. There is no background messaging service. A spreadsheet export contains contract fields only, without attachments or reminder history.

[Third-party notices](./vendor/NOTICE.txt) cover JSZip, PDF.js, and the bundled PDF resources.
