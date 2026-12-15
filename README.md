# ByteTide · 潮速

**The file is already full size. How much actually arrived?** ByteTide reads download counters, keeps process writes separate, and works backwards from a deadline to show the speed you need or how long you can afford to pause.

[**Download the offline dashboard**](https://github.com/wangjiajie265-svg/ByteTide/releases/download/v0.1.0/ByteTide.html) · [Windows collector and source](https://github.com/wangjiajie265-svg/ByteTide/archive/refs/tags/v0.1.0.zip) · [Delayed commits](docs/batched.png) · [Phone layout](docs/mobile.png)

![A harbour illustration, cumulative counter and process-write curves, plus a deadline calculator](docs/preview.png)

## 先看网页示例

下载 ByteTide.html，直接用浏览器打开。页面包含三组模拟记录。点击 **延迟记账**，可以看到进程仍有写入、但下载计数已停止更新的情况。输入离截止时间还有几小时和假设持续网速，查看能否完成或还可以暂停多久。网页本身不读取其他软件的数据库。

## 采集自己的进度

1. Windows 上解压上方源码包，安装带 Tk 的 Python 3.12。百度网盘桌面端需要有一个正在下载的文件夹任务。
2. 双击 **observe.pyw**，点「开始采样」并选择仓库之外的保存目录。每 5 秒读一次，最多 10 分钟。关掉窗口也能结束观察。采集器不会控制下载。
3. 点「打开报告」。HTML 是本地快照，采集中可以刷新页面读取新数据。旁边的 CSV 可以再次导入网页。
4. 可选安装 `psutil`，同时记录网盘下载宿主进程的写入量。进程写入包含缓存和其他任务，只作为活动提示。若计数长时间未更新，工具会暂停推算剩余时间。

客户端内部结构可能随版本改变。当前适配器只处理一个活动文件夹队列。出现多个候选、分卷总量不一致、任务消失或数据库不可用时，会停止并保留已写出的记录。文件名、目录、下载地址、账号和任务 ID 不写入报告。总量、时间和速率仍可能敏感，分享前请检查。

## Optional read-only capture

The HTML works offline with any supported CSV. The Windows collector is separate. It opens a Baidu Netdisk desktop transfer database using SQLite URI read-only mode plus `query_only`. It does not copy credentials, parse URLs, send requests, change power settings or issue download commands.

```sh
python capture.py --baidu --seconds 600 --period 5 --output ../queue.csv --report
```

Pass `--db PATH` instead of `--baidu` to select one specific compatible database. Optionally install `psutil` and add `--io`. Use a new output path. Read snapshots cover numerical counters only. Progress may be stale until the desktop client commits its state. If a folder vanishes from the active queue, the tool does not assume success.

The observed schema keeps completed files in the parent counter. Outstanding children include partial downloads, even for a child currently waiting. A single grouped query reads both in the same snapshot. ByteTide requires

```text
parent total = parent completed + sum(outstanding child sizes)
recorded progress = parent completed + sum(outstanding child completed bytes)
```

When a 400-byte child with 390 bytes already counted finishes, the parent gains 400 but the partials lose 390. Total progress advances by 10. A unit test checks this transition.

## Bring your own counters

```csv
seconds,done,total,writes
0,2500000,10000000,0
5,2500000,10000000,740000
10,3700000,10000000,1500000
```

Use increasing elapsed seconds and integer byte counts. Only the first three columns are required. The full collector format appends `finished,active,pending` after `writes`. A counter reset or total change starts a new analysis segment. A reset of the optional I/O counter does not change progress. The graph uses decimal units. Exported logs retain the earlier rows.

## How long can I disconnect?

Given remaining bytes R, available seconds D and assumed sustained speed V, the required rate is R/D. The available pause budget is D − R/V. A negative budget is displayed as a shortfall in bytes. This is conditional arithmetic. It remains usable even when there is too little evidence to extrapolate a speed.

For fresh counters, the estimator scores trailing windows on already observed blocks, combines them with a time-weighted average of complete increments, and uses completed increments alone for repeated batches. The dashboard waits for at least five positive updates, three analysis windows of history and a recent change before extrapolating. A short-term rate projected over many hours can be wrong. The display is a scenario, not a completion guarantee.

## Measurements

The [reproducible benchmark](tools/bench.py) uses all 142 Norway traces in a [pinned Pensieve-PyTorch test split](https://github.com/linnaeushuang/pensieve-pytorch/tree/4c1ecda7f6cd3f4cf17cacb8c3ea3cb4b82cc37f/data/cooked_test_traces). It integrates the Mbps sample up to the next timestamp. At each eligible 7-second checkpoint after warm-up, only the prefix is available for prediction. A second replay deliberately withholds counter updates for ten seconds at a time. The target in both cases is the next interval's true mean throughput.

Mean absolute rate errors in **decimal KB/s**, lower is better. Last batch divides the last increment by elapsed time between positive updates. EMA uses a fixed 0.15 weight every second. All methods receive identical visible observations.

| Counter update interval | Horizon | Forecasts | Last second | EMA | Last batch | ByteTide |
|---|---:|---:|---:|---:|---:|---:|
| 1 s | 5 s | 4,002 | 27.072 | 30.661 | 27.072 | **26.888** |
| 1 s | 15 s | 3,785 | 34.374 | 33.578 | 34.374 | **32.487** |
| 1 s | 30 s | 2,958 | 39.852 | 37.468 | 39.852 | **36.619** |
| 10 s | 5 s | 4,002 | 292.318 | 71.726 | **40.324** | 41.384 |
| 10 s | 15 s | 3,785 | 289.439 | 70.824 | 41.401 | **40.998** |
| 10 s | 30 s | 2,958 | 254.993 | 71.403 | 43.805 | **42.001** |

The simple last-batch method wins the shortest batched test. The largest improvement comes from understanding delayed commits. The traces are short mobile-network sessions, not multi-day desktop downloads. These are development measurements on the same traces used to refine the estimator. They evaluate the forecast function at fixed horizons, separately from the dashboard's suppression rules. [Full results including mean, median and 90th percentile errors](docs/results.json).

## Build and verify

Python 3.12 and Node 22 suffice for the base tests and demo. No client database is needed for testing. Fixtures use SQLite in temporary directories.

```sh
python build.py
node --test tests/model.test.js
python -m unittest discover -s tests -v
```

Open `dist/ByteTide.html`. Optional offline browser test and benchmark download.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser.py
python tools/bench.py build/network --download
```

The code and original SVG illustration are [MIT licensed](LICENSE). The benchmark credits the Norway [HSDPA bandwidth traces](https://datasets.simula.no/hsdpa/) by Haakon Riiser, Paul Vigmostad, Carsten Griwodz and Pål Halvorsen. Related research includes [Probabilistic Progress Bars](https://people.tuebingen.mpg.de/mkiefel/projects/mlprogressbar/). Only aggregated benchmark results and synthetic examples ship in the public project.
