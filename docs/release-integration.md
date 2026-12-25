# Consolidated One More release

This integration retains every original #150–#211 PR head as a Git ancestor, plus the two lane integration heads #212 and #213. Code changes are reconciled rather than discarding a lane. Older visual baselines are superseded by the integrated keyless baseline. No runtime flag is enabled, no live provider or database binding is introduced, and no package art/recordings are checked in.

Cross-feature reconciliation: complete profile/Palace/Mementos/challenge/compendium/bond save projection shared by manual, autosave and cloud checkpoints; exact replay setup and checkpoint fields (difficulty rules, Wild Card selections, bond ranks, bestiary, Showtime); accessible keyboard and gamepad/scene transitions for all local modes; next-wave preload and deterministic action timeline; optional injected lobby/online/spectator/raid/ranked/cloud adapters without production credentials. Ranked rewards are projected by the verified ledger, separate from editable local achievements. Cloud sync refuses to hydrate mid-combat, online match or raid. Palace/Mementos/Challenge keep their separate resource rules.

The production deployment remains a separate explicit owner operation. Account auth/WSS, persistent stores, provider configuration, production live match/ranked/cloud activation, licensed assets, representative device/controller/performance and human release validation remain distinct acceptance gates where documented in the individual tickets. See original PRs and docs for details.

## Exact ancestry audit

| PR | Exact head fetched from GitHub |
| --- | --- |
| #150 | `c63e75e841f11eb8fa96475bddefa1d293f1507a` |
| #151 | `8aa26284142024cb8efd6a284572b1edc95dc4ee` |
| #152 | `bab60c895da4b1e9db4e78a4b28f4ed78d7047df` |
| #153 | `64f174953647ce2e996510ad039648e61c249765` |
| #154 | `1efb3d8769029b98f6d2c7c3628536a0e5b01ecc` |
| #155 | `0f723f35ad426f1c7caac9917dcbd9e4d14d4120` |
| #156 | `f587f679594517f0ebcc18ba89b59ef7d6de918a` |
| #157 | `0eb5bca8bc42e74bd9e8e8f8c4afbee1f893320f` |
| #158 | `1371d52d1b90cad24f0c5cb9f53cebdc742183ad` |
| #159 | `de60d2d3d8bfe5029591fc1d8dede4ce596dd834` |
| #160 | `79aeed9745157b61e9166d309c58ade93324184f` |
| #161 | `b7a33bf2b15518744cef9fba204931f6c4a0cd88` |
| #162 | `90abb41ecbc171ed5124dc52a343b427301e17c7` |
| #163 | `0a10aa9ebec5dc345cfea37cf41ac6c200ba0530` |
| #164 | `99db44b0b8408a055e176c8555698df3f837547c` |
| #165 | `793436d046f1e40aceab6d43c6a707c7f6ea98f1` |
| #166 | `96739f8199d3c5b0beb30455fa87df24b82098cc` |
| #167 | `1d95b94c7dfee8dfadb4f125504604fa7bb60703` |
| #168 | `aed5a2287210b205c4111c20b274609df346129c` |
| #169 | `b442c91f481eb54feda01e2c64c772bb118c6ff5` |
| #170 | `e3368f56af96e8d67e09fd7c0dff0cfcb7b37789` |
| #171 | `91903afe298d0f088bcf11b16166e2d45e50634f` |
| #172 | `2c1f3e3ecbb973072331a4913bb1187e63e7a564` |
| #173 | `6741f1740c7a5b57f53684d9af8bec8e129010cc` |
| #174 | `71658714c216a844832e5273293d23835144ca32` |
| #175 | `b3b93ea7138914ad9eafe3d60760441312a5319e` |
| #176 | `6a24ba0069f18b35fad47639b987b8643458bdf5` |
| #177 | `2ad424f6e65a2b5fec37358992df93d4807e922c` |
| #178 | `80cf0e7b12596ea5dc21b1e85d8fe18ea6646c6e` |
| #179 | `0d2cfec124fa05db4ac32969bcd42c16483dace1` |
| #180 | `d74432f0eed86dd37d7a1a8349a2c4d383b79de4` |
| #181 | `0d4742b2a9ce38c2e4a1cad3cd71deece62d0dde` |
| #182 | `c4df66fd62ef8e7173a509fe2fb24a0230e6eb0a` |
| #183 | `e061e0f46c5480d1d171b743a6c3aa784998a201` |
| #184 | `6f6660eea5bb7a4b355b2ac3b8102925b2c6e54c` |
| #185 | `be8c589360b2d92485a53c84c5061f256911a539` |
| #186 | `79797a8b81a99a377f8f82093c8edad8b8df0c2f` |
| #187 | `f76c11c159702e0733678da186fffaed4fc1bf76` |
| #188 | `cd0783905f678917170a13b966ab002bff28b2a7` |
| #189 | `3c4ce5c5a2f8b44128fd6a9ca617d968c3ed6a5e` |
| #190 | `8edd2ce2f7b42879af555c98125ff7cafedf035f` |
| #191 | `bb5f7e90b37d901ec44b0640271a9cb3b52cbfe2` |
| #192 | `6bf8b11db685fcdeb34f99e1078c13eaab1c571a` |
| #193 | `de0c50821e1aca54d6392211d140f2a862ac79c8` |
| #194 | `c1ddfd9442b013f332d9cdfa8d072b10d98582bd` |
| #195 | `33a92d52d91a6684afee3ac4dd8cad288aaf0053` |
| #196 | `1f96d76f51764d6d53c0525f147adaddbc440622` |
| #197 | `acf9c3caa0fd2863266c20fa1667eb41e0bb64c1` |
| #198 | `e6bf4f1e8d357c2209c0729907112c4fa80a778c` |
| #199 | `55a18a7f9050148660b90ca3f4321cd67a14d492` |
| #200 | `515236f3ae640b6c673458a4e69b612cb986fb58` |
| #201 | `3921f222be8e4b865965a5d6e8b1674b3f271f4d` |
| #202 | `70aec6954222aa83c2f820d41a85214d2d9bfb2b` |
| #203 | `68a89a743635a52bca2b96a10406e1478771e72a` |
| #204 | `06b4b218ccefd529de7297e6ed987d6775633ec1` |
| #205 | `16c53db9cf9321e05a9b4a6aae54f8ce48d3343a` |
| #206 | `1aac3dccbf34a8f804ef3d0c8b3bdd9c9eb08c87` |
| #207 | `da2894546090cb6c7f13d74eda16d5077dbff483` |
| #208 | `e0f706a91820b62b86d832370b99e84c4882e942` |
| #209 | `bf311f71a9efc3c7f26908428730add95292d12d` |
| #210 | `d2d7e072040136ca1a712ff613fb88214be8e7c9` |
| #211 | `cbcaef9ee95ddf7b821d1d6d6062773f9a54f2a3` |
| #212 | `ccdf4a2f8ff67163f6390e3b82cd3f6e46f9fc15` |
| #213 | `96e23a5318d328b78a8046ee5b9eac86adb28e31` |
