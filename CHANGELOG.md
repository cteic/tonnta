# Changelog

## [0.2.0](https://github.com/cteic/tonnta/compare/v0.1.0...v0.2.0) (2026-12-14)


### Features

* **app:** show waves and wind in the widget from schema v3 ([2074848](https://github.com/cteic/tonnta/commit/2074848862a912d49772ef45d56483499ed07a03))
* **web:** return facts-only schema v3 from MCP and worker ([6bce20c](https://github.com/cteic/tonnta/commit/6bce20cbee2d2272b7bc9b05d8ac22897f1371fd))
* **web:** store raw forecast facts in the diary ([c7b74c2](https://github.com/cteic/tonnta/commit/c7b74c28884e4058a0ffb3715031178a2240a1a0))


### Bug Fixes

* **app:** keep surf notices and record the facts-only widget ADR ([4d4e078](https://github.com/cteic/tonnta/commit/4d4e0786ed414a0120aa6620f3cb1cd3bcda94ec))
* **app:** show storm notices for off-hour intervals and first light ([71c503c](https://github.com/cteic/tonnta/commit/71c503cf32142f4effa76a01eb9bf1771f625a96))
* **data:** reject swim reasons and verdict labels in the v3 guard ([c69a6d1](https://github.com/cteic/tonnta/commit/c69a6d1bb5729290068a948dc2c3b24b57df6cb2))
* **web:** keep legacy verdicts stored but hidden ([81c22e0](https://github.com/cteic/tonnta/commit/81c22e07b977f763c61d6e253d96e6ca3afe0f40))
* **web:** keep verdicts and swim verdicts out of the surf page data ([5108572](https://github.com/cteic/tonnta/commit/510857252a46484273808b2e3b19a23780377cef))
* **web:** keep verdicts and swim verdicts out of the surf page data ([f16682e](https://github.com/cteic/tonnta/commit/f16682ee01c569610df3c5de012cd174d98e8ab1))
* **web:** save and delete beach checks one record at a time ([5a2e2bf](https://github.com/cteic/tonnta/commit/5a2e2bfcf231658fdfff97b8c5a5bb0f3e1f6450))
* **web:** stop offering GO alert sign-up while alerts are paused ([09d170d](https://github.com/cteic/tonnta/commit/09d170dd55f617794c7602effb60f210f7a4c5c3))
* **worker:** pause GO push alerts behind a GO_ALERTS setting ([3b981f2](https://github.com/cteic/tonnta/commit/3b981f2cc68e8a6c4774529f1c5ed5f6afcad1e6))
* **worker:** pause GO push alerts behind a GO_ALERTS setting ([918eee5](https://github.com/cteic/tonnta/commit/918eee513631f061f0a4119f1e0880bf037f436e))

## 0.1.0 (2026-12-12)


### Features

* **app:** add a Settings screen with theme, data sources and version ([92689c9](https://github.com/cteic/tonnta/commit/92689c97c64f1c903b221dc808002538e4e94a2b))
* **app:** add a tide times screen for the chosen spot ([f2af054](https://github.com/cteic/tonnta/commit/f2af054504af95b63c8164267832cceaeb9b815b))
* **app:** let people choose their surf spot ([002f14c](https://github.com/cteic/tonnta/commit/002f14c575bfbbe3bf63c59ce259448169ecddcc))


### Bug Fixes

* **app:** make the fixture switch a module so the app typechecks ([9ad734a](https://github.com/cteic/tonnta/commit/9ad734a4fc776bd93386fa0463c72589b00de330))
* **deps:** take the 12 Dec Expo SDK 58 patches ([8b8ce2c](https://github.com/cteic/tonnta/commit/8b8ce2c0d1b10a16bb2fedd02d660ff3ebd610d9))
* **deps:** take the 12 Dec Expo SDK 58 patches ([b9b06fc](https://github.com/cteic/tonnta/commit/b9b06fc48e1c2b4e3aa0d8602659efa5c9ac860d))
* **ui:** darken the Day accent so its text meets WCAG AA ([9a3f01e](https://github.com/cteic/tonnta/commit/9a3f01ec3080573561abed68c6425b9c9f2565dd))
