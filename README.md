# 独立研究文章页面

这是独立的静态网站，不依赖原 homepage、Jekyll、博客主题或在线 CDN。
英文入口为 dist/index.html，中文入口为 dist/zh.html。
独立页面最初由 SOURCE.json 记录的版本移植，后续调整见 VERIFICATION.md。

## 直接预览与部署

dist 文件夹已经生成，可以用任意静态 HTTP 服务预览，也可以整体上传到
GitHub Pages、Netlify、Cloudflare Pages 等静态托管服务。无需构建命令或 Ruby。
所有资源使用相对地址，支持部署到域名根目录或子目录。

例如使用 Node.js 环境：

    npx serve dist

打开终端给出的本地地址。也可以直接打开 dist/index.html；
正式预览使用 HTTP，以加载互动图的数据文件，并保证字体、剪贴板和浏览器安全策略的一致性。
直接通过 file:// 打开时，互动图会保留静态替代图。

## GitHub Pages

- 英文：https://yichenblue.github.io/power-laws/
- 中文：https://yichenblue.github.io/power-laws/zh.html
- 独立仓库：https://github.com/yichenblue/power-laws

推送到 main 后，GitHub Actions 将 dist 文件夹部署到 GitHub Pages；也可以手动运行
Deploy standalone article 工作流。页面已设置独立地址的 canonical 与 og:url。
正文修改后须先运行下方构建命令，并一并提交更新后的 HTML。
原 homepage 和旧博客的入口、内容及重定向均不改变。

## 编辑

- 英文正文：source/en.md
- 中文正文：source/zh.md
- 页面结构：source/template.html.erb
- 独立页面基础样式：dist/assets/css/standalone.css
- 文章配图：dist/assets/images/
- 目录、论文链接预览、系统主题适配：dist/assets/js/

正文保留了原 Markdown 的 front matter，未使用的博客字段不会参与构建。
资源路径已转换为本地相对路径。不要改变公式原有分隔符。
正文修改后，运行可选的轻量构建：

    bundle install
    bundle exec ruby build.rb

该构建只生成两份 HTML，不需要原网站、Liquid 或 Jekyll。页面样式和资源直接保存在 dist 中。

## 保留功能

中英文切换、响应式目录与当前章节提示、折叠推导、数学公式、
论文链接悬停与复制、随系统自动切换的深浅主题、可选阶段的训练时钟动画、可旋转的曲率与梯度更新图、谱权重联动图、forcing／单次 memory response／SGD loss 实验联动图、可点击的 forcing–memory 相图，多 checkpoint 8-1-1 实测 loss／learning rate 联动图，按区域或边界选择代表例的 preserve／change／destroy schedule 相图，三个 124M 数据集的 memory exponent 扫描与训练语料 token 频率三联图，以及 ImageNet-32 的 loss 拟合／原始像素谱对照。
动画默认暂停，支持播放／暂停、重播和进度拖动；减少动画偏好下按阶段直接切换。
互动图的数据、脚本和静态替代图均随页面打包，原 GIF 保留存档。
页面不提供手动主题按钮，也不会读取之前保存的手动主题偏好。
字体和 MathJax 3.2.2 已随页面打包；论文引用和代码仓库依然是正常的外部链接。

多 checkpoint 图支持选择训练分叉点、放大、读取实测点和重播；loss 未作平滑，
learning rate 显示实际 schedule 的分段平均值。可复现的精简输入随 source/data/checkpoint-decay/ 打包。
Schedule 相图沿用论文原始矢量图，固定显示 IM 的 qK=1.45，默认选择 preserved 代表点。点击六个区域或边界可载入代表参数；始终可见的 theta 与 q0 两个滑条可继续调整参数，并联动点位、区域状态及 clean excess loss、label-noise gap、总 excess loss 渐近示意。支持键盘操作，不提供 Memory 下拉框或固定指数开关。
Memory exponent 扫描图的每个面板仅显示橙色 8-1-1 尾部误差曲线，使用静态图例；支持统一放大到 1 附近，以及在三个数据集中同步读取同一个扫描点，没有曲线选择按钮、时间滑条或自动播放。每条曲线始终除以自身在全部 49 个扫描点上的最小误差，缩放不改变归一化。原始扫描 CSV 与来源记录保存在 source/data/qk-profiles/，由 tools/generate_qk_profiles.py 导出 dist/assets/data/qk-profiles-124m.json；导出不重新拟合或平滑。CSV 和 JSON 中的 WSD 结果保留供追溯，不在此图显示。
Token 频率图使用三个冻结的 2.5B-token 训练语料的完整 GPT-2 计数，包含文档结束 token；双对数坐标中显示实际频率与归一化的 1/r 参照，不拟合 Zipf 指数。支持悬停、点选和键盘同步读取同一排名，点选可固定或取消固定，Escape 或清除按钮取消选点；移动端可横向滑动。精简计数与来源记录保存在 source/data/corpus-zipf/，由 tools/generate_corpus_zipf.py 导出 dist/assets/data/corpus-zipf.json。
ImageNet-32 图并列展示论文采用的 8-1-1 surrogate 拟合（qK≈1.440）和原始像素协方差谱。Loss 图默认采用论文的第 35–50 epoch 展示区间，可切换完整训练；谱图保留全部 3,072 个特征值，标出固定的 16–256 拟合秩区间。所有原始测量与预测均保留，放大不重新拟合。数据和来源哈希随页面打包，正文及折叠细节说明谱指数换算和论文采用的 5,470 点拟合流程。
七参数探索图放在 surrogate 公式解释之后，初始值采用开头动图的 300M OpenWebText、8-1-1 七参数自由拟合（qK≈0.989）。保留 Constant、8-1-1、WSD、Cosine 四种理想化 LR schedule，固定 batch size=16，共 1,586,928 次更新，横坐标统一为线性训练步数 Step，调参和切换 schedule 时各轴范围保持固定。基准 LR 滑条在 0.0005–0.1 间按对数调节，初始值 0.005；三种 decay 的终点始终为基准值的 10%。曲线为模型计算结果，不是新增实测数据；同图展示总 loss、含 floor 的 forcing 与累积 memory，满足 L=F+M；调整七参数后，点线显示当前 schedule 和基准 LR 下的初始七参数曲线。七个滑条保留固定初值刻线，切换 schedule 保留调整后的参数，重置同时恢复完整精度的拟合值和基准 LR。
互动图的模型、数据来源和复现命令见 VISUALIZATIONS.md。

## 来源与许可

仍使用的外部配图保留论文归属与 CC BY 链接，不代表所有内容采用同一许可。
字体许可见 dist/assets/fonts/research/ 下的 OFL 文件。
MathJax 来自官方 npm mathjax 3.2.2 包，许可证见 dist/assets/vendor/mathjax/LICENSE。
