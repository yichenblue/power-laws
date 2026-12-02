---
layout: single
title: "幂律不是终点：从解释学习曲线到预测大模型训练"
date: 2026-09-28
permalink: /posts/power-laws/zh/
redirect_from:
  - /posts/when-do-learning-curves-follow-power-laws/zh/
lang: zh-CN
locale: zh-CN
date_format: "%Y年%m月%d日"
excerpt: "从同一个 checkpoint 出发，换一种训练方案，能否预测新的 loss 曲线？从 SGD 的误差传播和噪声记忆，到 300M nanoGPT 的跨 schedule 检验。"
tags:
  - scaling laws
  - stochastic optimization
  - language models
author_profile: false
post_navigation: false
related: false
research_article: true
read_time: true
reading_guide:
  # Approximate prose-reading time: 300 Chinese characters/minute plus
  # 160 non-Chinese words/minute, excluding math; optional details counted separately.
  main_minutes: 19
  optional_minutes: 20
  navigation_label: 文章导航
  sections_label: 文章章节
  title: 本文目录
  overview_label: 概览
  sections:
    - title: "为什么学习率变小，loss 反而下降得更快？"
      id: why-loss-drops-when-learning-rate-falls
    - title: "一次扰动不会在下一步自动消失"
      id: why-sgd-has-memory
    - title: "每个方向都指数衰减，为什么总和会出现幂律？"
      id: where-power-law-decay-comes-from
    - title: "控制学习进展和噪声注入，需要两个量"
      id: how-data-and-schedules-change-loss
      subsections:
        - title: "记忆消退的速度决定 schedule 能做到什么"
          id: three-kinds-of-memory
        - title: "退火可以减少新噪声，但不能立即清除旧噪声"
          id: how-training-schedules-transform-the-response
    - title: "回到大模型：用改变训练方案来检验机制"
      id: from-theory-to-llm-pretraining
      subsections:
        - title: "同一条路径，换一种实现"
          id: two-implementations-of-the-same-ratio-path
        - title: "改变路径，参数不动还能预测吗？"
          id: fit-one-schedule-and-predict-another
    - title: "一个尚未解释的现象：记忆指数接近一"
      id: why-does-the-memory-exponent-keep-landing-near-one
    - title: "从解释曲线到检验预测"
      id: from-explanation-to-prediction
    - title: "论文、代码与延伸阅读"
      id: further-reading
toc: true
toc_sticky: true
classes: wide
header:
  teaser: /images/power-laws-have-a-clock/main-fig2-loss.png
---

[论文（arXiv）](https://arxiv.org/abs/2609.40148) · [代码（GitHub）](https://github.com/yichenblue/spectra-to-schedules-in-pretraining) · [English](./index.html)
{: .research-links}

Yichen Wang · Fanghui Liu · Yudong Chen

假设一个语言模型已经训练到某个 checkpoint。接下来，你准备改变学习率，或者增大 batch size。能否不先把所有方案都跑一遍，就预测它们后续的 loss？
{: .research-lead #introduction}

在已有曲线上拟合一条幂律，并不能直接回答这个问题。拟合告诉我们过去的 loss 如何下降；训练方案改变后，下降速度和曲线形状都可能改变。我们希望找到一种描述：它既解释学习曲线从哪里来，也能把已观测的训练响应用于预测新的训练方案。

<figure id="training-clock-animation" class="research-interactive-figure">
  <div data-training-clock data-clock-src="./assets/data/training-clock.json" data-lang="zh">
    <img class="training-clock__fallback" src="./assets/images/training-clock-static.svg" alt="Intrinsic time 下的 WSD 与 8-1-1 配对曲线；选择阶段可以对比时钟、拟合和冻结参数后的预测。" width="800" height="460" loading="eager" fetchpriority="high" decoding="async">
  </div>
  <figcaption id="training-clock-setup"><strong>图 1. 只拟合一种训练方案，再预测另一种。</strong> 灰线是 300M nanoGPT 以固定学习率和 batch size 进行 SGD 训练的最后一段。从同一检查点出发，8-1-1 分两次降学习率（橙色），WSD 逐渐降学习率（蓝色）。每组的深色曲线固定 batch、降低学习率，浅色曲线固定学习率、按对应倍数增大 batch，使两条轨迹的 \(B/\eta\) 匹配。把横轴从更新步数换成累计学习率（intrinsic time），同色的两条验证 loss 曲线就接近重合。沿用 <a href="https://arxiv.org/html/2509.19189v4#S6.SS2">Li et al. (2025)</a> 的方法，我们只用 8-1-1 的深橙色曲线拟合 FSL。固定这组参数，只把输入的 schedule 换成 WSD，模型也能预测 WSD 的验证 loss 轨迹（蓝色长虚线）。</figcaption>
</figure>

训练一边消除已有误差，一边通过随机梯度引入新的扰动。当前 loss 同时包含尚未学会的信号和过去扰动留下的影响。学习率与 batch size 会改变两者之间的平衡。

我们先在可解析的随机特征模型中研究这套机制，再把得到的响应结构用于 LLM。本文围绕两个问题展开：什么条件会产生幂律？如果改变训练方式，哪些量能帮助我们预测新的 loss 曲线？

## 为什么学习率变小，loss 反而下降得更快？
{: #why-loss-drops-when-learning-rate-falls}

在 warmup–stable–decay（WSD）训练中，学习率在预热后保持稳定，再在最后一段下降。一个常见现象是：学习率开始减小时，原本缓慢下降的 loss 反而出现明显下弯。[MiniCPM 的实验](https://arxiv.org/abs/2404.06395)就展示了这一现象。如果只把学习率理解成“每一步学多少”，这看起来有些反直觉。

关键在于，SGD 的一步更新不只带来学习进展，也带来采样扰动。用一个 minibatch 估计总体梯度时，估计误差会把参数推离全梯度更新的位置。减小学习率既减慢确定性更新，也减小这种随机扰动。如果后者带来的收益更大，loss 就可能更快地下降。

因此，一条学习曲线变陡，并不一定说明模型更快地学会了信号，也可能是训练新制造的误差减少了。只看一个拟合指数，很难区分这两种情况。

我们也在 124M nanoGPT 的四个训练阶段做了类似的干预。从任一 checkpoint 出发，将两次降低学习率的 8-1-1 分支与恒定学习率的轨迹对照，可以看到拐点出现在什么时候。

<figure class="checkpoint-decay research-interactive-figure" id="checkpoint-decay" data-checkpoint-decay data-source="./assets/data/checkpoint-decay.json?v=20261126" data-adam-source="./assets/data/checkpoint-decay-adam.json?v=20261201" data-lang="zh">
  <div class="checkpoint-decay__fallback"><img src="./assets/images/checkpoint-decay-static.svg" width="780" height="480" alt="SGD 在 OpenWebText 上训练 124M nanoGPT 时，四条 8-1-1 分支的 validation loss 和学习率。"></div>
  <div class="checkpoint-decay__interactive" hidden></div>
  <figcaption><strong>不同训练阶段，learning-rate decay 都会改变 loss 曲线。</strong> 我们分别用 SGD 和 Adam 在 OpenWebText 上训练 124M nanoGPT。两种优化器在相同的四个 token 位置从各自的恒定 LR 主线分叉。选择 checkpoint，可以比较学习率下降后两组实验的 loss。</figcaption>
</figure>

<details markdown="1">
<summary>实验设置</summary>

两组实验使用相同的初始化、训练 tokens、大小为 16 的 batch 和含 1,024 个 contexts 的验证集。SGD 和 Adam 的峰值学习率分别为 0.1 和 0.0003。四条分支分别从 0.65B、1.30B、2.60B 和 5.20B tokens 开始。8-1-1 将完整训练时长按 80%、10%、10% 分为三段，各段目标学习率为峰值的 1、1/√10 和 1/10。下图显示实际执行的分段平均学习率。同时选择两种优化器时，纵轴显示该段学习率与各自峰值之比。

总览从 0.4B tokens 开始。实心点标出分支的实测 loss，空心点标在恒定 LR 主线上距游标最近的实际评估位置。两条恒定 LR 主线均在 5.20B tokens 处结束。分叉后降幅等于分叉点的 loss 减去分支当前的 loss。[SGD 数据与 token 网格](./assets/data/checkpoint-decay.json) · [相同网格上的 Adam 数据](./assets/data/checkpoint-decay-adam.json)。

</details>

这也解释了为什么我们不能把 scaling law 的指数只当作模型或数据的固定属性。[Kaplan et al. (2020)](https://arxiv.org/abs/2001.08361) 和 [Chinchilla](https://arxiv.org/abs/2203.15556) 用经验幂律帮助分配模型规模与训练数据；这里我们关注组成这些计算最优结果的单条训练轨迹：在模型与数据来源固定后，schedule 怎样改变 loss？

<details id="scaling-law-background" markdown="1">
<summary><strong>背景：跨模型、数据与训练方案的 scaling law</strong></summary>

[Kaplan et al. (2020)](https://arxiv.org/html/2001.08361v1#S1.F1) 的实验展示了计算量、数据量与模型规模上的幂律关系：

<figure id="scaling-law-overview" style="display:block;max-width:680px;margin:1.4em auto;">
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0;background:#fff;padding:6px;border-radius:4px;">
    <!-- Preserve the original unequal panel boundaries and a shared scale when stacking. -->
    <div style="overflow:hidden;min-width:0;width:100%;max-width:260px;margin:0 auto;">
      <img src="./assets/images/kaplan-2020-scaling-laws.svg" alt="Kaplan 等人的计算量缩放图：浅色训练轨迹及其高效前沿呈现幂律趋势。" style="display:block;width:283.201761%;max-width:none;height:auto;margin:0;clip-path:inset(0 64.689485% 0 0);">
    </div>
    <div style="overflow:hidden;min-width:0;width:100%;max-width:260px;margin:0 auto;">
      <img src="./assets/images/kaplan-2020-scaling-laws.svg" alt="Kaplan 等人的数据量缩放图：test loss 随数据集增大而有规律地下降。" style="display:block;width:283.201761%;max-width:none;height:auto;margin:0;clip-path:inset(0 31.599757% 0 35.310515%);transform:translateX(-34.200121%);">
    </div>
    <div style="overflow:hidden;min-width:0;width:100%;max-width:260px;margin:0 auto;">
      <img src="./assets/images/kaplan-2020-scaling-laws.svg" alt="Kaplan 等人的参数量缩放图：test loss 与非 embedding 参数量之间近似遵循幂律。" style="display:block;width:283.201761%;max-width:none;height:auto;margin:0;clip-path:inset(0 0 0 68.400243%);transform:translateX(-66.544864%);">
    </div>
  </div>
  <figcaption><strong>计算量、数据量与模型规模上的 scaling law。</strong><a href="https://arxiv.org/html/2001.08361v1#S1.F1">Kaplan et al. (2020), Figure 1</a>。</figcaption>
</figure>

计算预算固定时，模型越大，能用于训练的 token 就越少。Chinchilla（[Hoffmann et al. (2022)](https://arxiv.org/html/2203.15556v1#S3.SS3)） 用**幂律形式的 scaling law** 拟合这种权衡：一个具有 \\(N\\) 个参数、训练了 \\(D\\) 个 token 的模型，其最终 loss 近似为

$$
L(N,D)\approx L_\infty+\frac{A_N}{N^\alpha}+\frac{A_D}{D^\beta}.
$$

其中，\\(L_\infty\\) 是拟合得到的 loss floor。两个额外 loss 项都按幂律下降：模型规模项按 \\(N^{-\alpha}\\) 下降，训练 token 数项按 \\(D^{-\beta}\\) 下降，其中 \\(A_N,A_D\\) 是拟合幅度，\\(\alpha,\beta\\) 是拟合指数。

把拟合曲线延伸到已有观测范围之外很容易，难的是判断什么时候可以相信它。模型、数据和训练方案都可能改变这些规律。

在 [Qiu et al. (2024)](https://www.opt-ml.org/papers/2024/paper78.pdf#page=6) 的合成回归实验中，MLP 学习一个频率分布呈指数衰减的目标时，得到的 compute–loss frontier 无法用幂律很好地描述。训练方案同样重要。在 [Porian et al. (2024)](https://arxiv.org/html/2406.19146v4#A9) 的语言模型实验中，幂律在调优后的训练方案下能够较好地外推，但在其他方案下，外推效果明显变差。

<figure id="scaling-frontier-triptych" class="research-frontier-triptych">
  <div class="research-frontier-triptych__scroll" role="region" aria-label="三幅 compute-optimal frontier 图；窄屏下可横向滚动" tabindex="0">
    <div class="research-frontier-triptych__panels">
      <a id="task-dependent-scaling-frontier" class="research-frontier-triptych__panel" href="./assets/images/qiu-2024-no-power-law.png" aria-label="查看 Qiu 图 3(c) 裁剪图的原始尺寸">
        <span class="research-frontier-triptych__title">(a) 合成回归</span>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 26 636 479" role="img" aria-label="Qiu 图 3(c)：合成 MLP 的 compute–loss frontier 偏离了虚线所示的最佳幂律拟合。">
          <image href="./assets/images/qiu-2024-no-power-law.png" width="636" height="615" />
        </svg>
      </a>
      <a id="training-dependent-scaling-frontier" class="research-frontier-triptych__panel" href="./assets/images/porian-2024-training-recipes.png" aria-label="查看 Porian 图 19 裁剪图的原始尺寸">
        <span class="research-frontier-triptych__title">(b) optimizer 调优（无衰减）</span>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 44 580 544" role="img" aria-label="Porian 图 19：optimizer 调优且 learning rate 不衰减时，更高计算量下的最优 loss 接近幂律外推结果。">
          <image href="./assets/images/porian-2024-training-recipes.png" width="1160" height="598" />
        </svg>
      </a>
      <a class="research-frontier-triptych__panel" href="./assets/images/porian-2024-training-recipes.png" aria-label="查看 Porian 图 19 裁剪图的原始尺寸">
        <span class="research-frontier-triptych__title">(c) cosine decay</span>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="580 44 580 544" role="img" aria-label="Porian 图 19：采用 cosine decay 时，更高计算量下的最优 loss 偏离了幂律外推结果。">
          <image href="./assets/images/porian-2024-training-recipes.png" width="1160" height="598" />
        </svg>
      </a>
    </div>
  </div>
  <div class="research-frontier-triptych__hint">横向滚动可查看全部三幅图；点击面板可放大。</div>
  <figcaption><strong>不同任务与训练方案下的幂律拟合。</strong>(a) 合成 MLP 回归；虚线为最佳幂律拟合。裁剪自 <a href="https://www.opt-ml.org/papers/2024/paper78.pdf#page=6">Qiu et al. (2024), Figure 3(c)</a>。(b–c) 语言模型的估计最优 loss 与计算量的关系；空心标记为最优 loss 估计，虚线为外推结果。裁剪自 <a href="https://arxiv.org/pdf/2406.19146v4#page=28">Porian et al. (2024), Figure 19</a>（<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>）。</figcaption>
</figure>

对于单个模型，在某个训练阶段，loss 可以拟合为

$$
L(t)\approx a\,t^{-p},
$$

其中，\\(t\\) 是训练步数，\\(a\\) 是拟合幅度，\\(p\\) 是这一阶段的下降指数。比较不同 learning-rate schedule 下的训练，就能看到训练方式如何影响 \\(p\\)。

[Mircea et al. (2025)](https://arxiv.org/html/2506.05447v1#A3.SS3) 比较了架构、数据和其他设置相同的两组独立训练：一组在 warmup 后使用 constant learning rate，另一组在 warmup 后使用 cosine decay。

<figure id="learning-rate-scaling-exponents" style="display:block;max-width:620px;margin:1.4em auto;">
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;background:#fff;padding:8px;border-radius:4px;">
    <div style="min-width:0;text-align:center;">
      <p style="margin:0 0 8px;font-size:0.85em;font-weight:600;">warmup + constant learning rate</p>
      <a href="https://arxiv.org/html/2506.05447v1#S2.F2" aria-label="查看 Mircea 等人的图 2">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 456" role="img" aria-label="图 2：14M–472M 模型在 warmup 后采用 constant learning rate 的 log–log loss 曲线及分段幂律拟合。" style="display:block;width:100%;height:330px;margin:0;">
          <image href="./assets/images/mircea-2025-constant-lr.svg" width="278.56315" height="411.96699" transform="translate(13.973956 16.79999)" />
        </svg>
      </a>
    </div>
    <div style="min-width:0;text-align:center;">
      <p style="margin:0 0 8px;font-size:0.85em;font-weight:600;">warmup + cosine decay</p>
      <a href="https://arxiv.org/html/2506.05447v1#A3.SS3" aria-label="查看 Mircea 等人的图 29 及 learning rate 对比">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 456" role="img" aria-label="图 29：采用余弦 learning rate 衰减的 log–log loss 曲线及分段幂律拟合；14M–472M 模型在训练后期的拟合斜率更陡。" style="display:block;width:100%;height:330px;margin:0;">
          <image href="./assets/images/mircea-2025-cosine-lr.svg" width="216" height="360" transform="matrix(1.3333333333333333 0 0 1.25 2.4 1.5)" />
        </svg>
      </a>
    </div>
  </div>
  <figcaption><strong>schedule 改变，拟合指数也会改变。</strong><a href="https://arxiv.org/html/2506.05447v1#A3.SS3">Mircea et al. (2025), Figures 2 and 29</a>。</figcaption>
</figure>

比较两个面板中的 144M 模型：cosine decay 将训练后期的拟合指数从 **0.023 提高到 0.036**。拟合斜率不仅取决于模型和数据，也取决于训练 schedule。

</details>

## 一次扰动不会在下一步自动消失
{: #why-sgd-has-memory}

设学习率为 \\(\eta_t\\)，batch size 为 \\(B_t\\)，minibatch 梯度误差为 \\(\xi_t\\)。普通 SGD 可以写成

$$
\theta_{t+1}=\theta_t-\eta_t\nabla\mathcal L(\theta_t)-\eta_t\xi_t.
$$

给定当前参数并独立采样时，\\(\xi_t\\) 的条件均值为零，协方差为 \\(\Sigma(\theta_t)/B_t\\)，其中 \\(\Sigma\\) 是单样本梯度的协方差。因此，每一步参数扰动的方差尺度是 \\(\eta_t^2/B_t\\)。

但扰动有多大，只是问题的一半。下一步更新从已经被扰动的参数出发，再下一步也是如此。过去的扰动可能很快被消除，也可能持续影响很久。我们把这种历史影响称为 memory；在这里，它指一次随机扰动对后来 loss 的影响能持续多久。

为了把它算清楚，我们使用固定表示的线性随机特征模型：输入经过一个固定随机映射，只有输出权重参与训练。对于 Gaussian 输入、平方损失和在线 SGD，在给定随机表示后，期望平方预测误差 \\(R_t\\) 满足精确递推

$$
R_t=F_t+\sum_{s<t}K_{t,s}\bigl(R_s+\sigma^2\bigr).
$$

\\(F_t\\) 是 forcing：初始目标误差在没有反馈时如何传播。\\(K_{t,s}\\) 是 memory kernel：第 \\(s\\) 步注入的误差如何影响第 \\(t\\) 步。噪声源包含剩余预测误差 \\(R_s\\)，也包含标签噪声方差 \\(\sigma^2\\)。所以即使标签完全干净，minibatch 采样仍然可能产生 memory。

这条方程还不是幂律假设。它先把问题拆开：已有误差怎样消退，新误差怎样产生，过去的误差又怎样留下来。对 LLM，我们不声称这条精确方程依然成立；需要接受实验检验的是它所提示的响应结构。

<details markdown="1">
<summary><strong>推导：SGD 噪声如何影响后续 loss</strong></summary>

固定更新步数 \\(n\\)、初始化 \\(\theta_0\\) 和确定性的 schedule \\((\eta_t,B_t)\\)。令 \\(\theta_t\in\mathbb R^p\\) 为第 \\(t\\) 次更新前的参数。每次更新都使用从同一数据分布中新采样的独立同分布样本。假设下述展开所需的光滑性条件和矩界成立。

**1. 采样噪声的大小。** 对于模型 \\(f_\theta\\) 和单样本 loss \\(\ell(f_\theta;z)\\)，记 \\(\mathcal L(\theta)=\mathbb E_z[\ell(f_\theta;z)]\\)，\\(g(\theta;z)=\nabla_\theta\ell(f_\theta;z)\\)。在第 \\(t\\) 次更新中，令 \\(z_{t,i}\\) 为该批次中的第 \\(i\\) 个样本。minibatch 梯度 \\(\widehat g_t\\) 及其采样误差 \\(\xi_t\\) 为

$$
\widehat g_t=\frac1{B_t}\sum_{i=1}^{B_t}g(\theta_t;z_{t,i}),
\qquad
\xi_t=\widehat g_t-\nabla\mathcal L(\theta_t).
$$

令 \\(\mathbb E_t\\) 表示以训练历史为条件的期望，\\(\mathbb E\\) 表示对所有批次取期望。定义单样本梯度协方差 \\(\Sigma(\theta)=\operatorname{Cov}_z(g(\theta;z))\\)。由样本的条件独立性可得

$$
\mathbb E_t[\xi_t]=0,
\qquad
\mathbb E_t[\xi_t\xi_t^{\!\top}]
=\frac1{B_t^2}\sum_{i=1}^{B_t}\Sigma(\theta_t)
=\frac{\Sigma(\theta_t)}{B_t}.
$$

参数扰动为 \\(h_t=-\eta_t\xi_t\\)，因此 \\(\mathbb E_t\lVert h_t\rVert^2=\eta_t^2\operatorname{Tr}\Sigma(\theta_t)/B_t\\)。这样就把依赖 schedule 的方差尺度 \\(\eta_t^2/B_t\\) 与依赖状态的梯度协方差区分开来。

**2. 单次扰动如何经过后续更新传播。** 定义全梯度更新映射 \\(D_t\\) 及其参考轨迹 \\(\bar\theta_t\\)：

$$
D_t(\theta)=\theta-\eta_t\nabla\mathcal L(\theta),
\qquad
\bar\theta_{t+1}=D_t(\bar\theta_t),
\qquad
\bar\theta_0=\theta_0.
$$

将扰动 \\(h_s=-\eta_s\xi_s\\) 仅注入第 \\(s\\) 次更新，其余步骤均使用全梯度更新。令 \\(\delta_t^{(s)}\\) 为相对于 \\(\bar\theta_t\\) 的位移。若 Hessian 局部 Lipschitz 连续，将两条轨迹的更新相减，并对 \\(t\ge s+1\\) 展开，可得

$$
\begin{aligned}
\delta_{t+1}^{(s)}
&=D_t(\bar\theta_t+\delta_t^{(s)})-D_t(\bar\theta_t)\\
&=\left[I-\eta_t\nabla^2\mathcal L(\bar\theta_t)\right]\delta_t^{(s)}
+O\!\left(\eta_t\|\delta_t^{(s)}\|^2\right).
\end{aligned}
$$

从 \\(\delta_{s+1}^{(s)}=-\eta_s\xi_s\\) 出发，仅保留线性项，得到

$$
\delta_n^{(s)}\approx-\eta_s A_{n-1}\cdots A_{s+1}\xi_s,
\qquad
A_t=I-\eta_t\nabla^2\mathcal L(\bar\theta_t).
$$

这里的 \\(A_t\\) 是沿参考轨迹的更新 Jacobian。矩阵乘积描述了后续更新如何改变原始扰动；空乘积为 \\(I\\)。

**3. 扰动如何改变最终 loss。** 令 \\(L_{\mathrm{val}}\\) 为 validation loss。定义 \\(G_{n,s}(\theta)\\) 为从参数 \\(\theta\\) 出发、自第 \\(s\\) 次更新起完成其余全梯度更新后得到的最终 validation loss：

$$
G_{n,s}(\theta)
=L_{\mathrm{val}}\!\left((D_{n-1}\circ\cdots\circ D_s)(\theta)\right),
\qquad
G_{n,n}(\theta)=L_{\mathrm{val}}(\theta).
$$

根据定义，\\(G_{n,s}=G_{n,s+1}\circ D_s\\)。

记 \\(\Psi=D_{n-1}\circ\cdots\circ D_{s+1}\\) 为从第 \\(s\\) 次更新后的参数到最终参数的映射，其坐标分量为 \\(\Psi_i\\)。于是 \\(G_{n,s+1}=L_{\mathrm{val}}\circ\Psi\\)，由二阶链式法则可得

$$
\begin{aligned}
\nabla^2G_{n,s+1}(\theta)
={}&\left[\frac{\partial\Psi}{\partial\theta}(\theta)\right]^{\!\top}
\nabla^2L_{\mathrm{val}}(\Psi(\theta))\,\frac{\partial\Psi}{\partial\theta}(\theta)\\
&+\sum_{i=1}^{p}
\partial_i L_{\mathrm{val}}(\Psi(\theta))\,\nabla^2\Psi_i(\theta).
\end{aligned}
$$

从 \\(\bar\theta_{s+1}\\) 出发，完成其余更新后到达 \\(\bar\theta_n\\)，且 \\(\frac{\partial\Psi}{\partial\theta}\\) 等于 \\(A_{n-1}\cdots A_{s+1}\\)。代入可得

$$
\begin{aligned}
\nabla^2G_{n,s+1}(\bar\theta_{s+1})
={}&(A_{n-1}\cdots A_{s+1})^{\!\top}
\nabla^2L_{\mathrm{val}}(\bar\theta_n)
(A_{n-1}\cdots A_{s+1})\\
&+\sum_{i=1}^{p}
\partial_i L_{\mathrm{val}}(\bar\theta_n)\,\nabla^2\Psi_i(\bar\theta_{s+1}).
\end{aligned}
$$

传播矩阵由此进入未来 loss 的曲率。第一项衡量 loss 对最终参数离散程度的响应。第二项刻画非线性更新引起的参数均值偏移：均值为零的扰动经过非线性传播后，均值未必仍为零。两者都有二阶贡献，因此都必须保留。

回到实际的 SGD 轨迹，定义 \\(\theta_s^+=D_s(\theta_s)\\)，即第 \\(s\\) 次更新中完成全梯度部分后的状态。由于 \\(\theta_{s+1}=\theta_s^+ +h_s\\)，取条件期望的 Taylor 展开给出

$$
\begin{aligned}
&\mathbb E_s\!\left[G_{n,s+1}(\theta_s^+ +h_s)-G_{n,s+1}(\theta_s^+)\right]\\
&\quad=\frac12\mathbb E_s\!\left[
h_s^{\!\top}\nabla^2G_{n,s+1}(\theta_s^+)h_s\right]
+O\!\left(\eta_s^3\mathbb E_s\|\xi_s\|^3\right)\\
&\quad=\frac{\eta_s^2}{2B_s}\operatorname{Tr}\!\left[
\Sigma(\theta_s)\nabla^2G_{n,s+1}(\theta_s^+)
\right]
+O\!\left(\eta_s^3\mathbb E_s\|\xi_s\|^3\right).
\end{aligned}
$$

线性项因 \\(\mathbb E_s[h_s]=0\\) 而消失；第二个等号使用了 \\(\mathbb E_s[h_sh_s^{\top}]=\eta_s^2\Sigma(\theta_s)/B_s\\)。高阶余项由未来 loss 在从 \\(\theta_s^+\\) 到 \\(\theta_s^+ +h_s\\) 的线段上的三阶导数控制。

**4. 汇总所有更新的影响。** 通过望远镜求和，中间的未来 loss 值相互抵消，剩下最终 SGD loss 与无噪声 baseline 之差：

$$
\begin{aligned}
L_{\mathrm{val}}(\theta_n)-G_{n,0}(\theta_0)
&=\sum_{s<n}\left[G_{n,s+1}(\theta_{s+1})-G_{n,s}(\theta_s)\right]\\
&=\sum_{s<n}\left[
G_{n,s+1}(\theta_s^+ +h_s)-G_{n,s+1}(\theta_s^+)
\right].
\end{aligned}
$$

取期望，并定义无噪声 baseline \\(F(n)=G_{n,0}(\theta_0)\\) 及响应系数

$$
K(n,s)
:=\frac12\mathbb E\!\left[
\operatorname{Tr}\!\left(
\Sigma(\theta_s)\nabla^2G_{n,s+1}(D_s(\theta_s))
\right)\right].
$$

令 \\(\mathcal E_n\\) 汇总所有更新中高阶余项的期望。代入第 3 步的展开式，得到

$$
\mathbb E L_{\mathrm{val}}(\theta_n)
=F(n)
+\sum_{s<n}\frac{\eta_s^2}{B_s}K(n,s)
+\mathcal E_n.
$$

这个计算并未去掉先前噪声的影响：\\(\theta_s\\) 本身已经依赖于此前的所有批次。因此，定义 \\(K(n,s)\\) 时取的平均也包含了先前噪声如何改变第 \\(s\\) 次更新所处状态的影响。

**5. 近似留下的误差。** 对于所考虑的采样历史，令 \\(M_{n,s}\\) 为各条 Taylor 展开线段上 \\(\|\nabla^3G_{n,s+1}\|\\) 的一致上界。则

$$
|\mathcal E_n|
\le\frac16\sum_{s<n}
M_{n,s}\eta_s^3\mathbb E\|\xi_s\|^3.
$$

忽略 \\(\mathcal E_n\\)，就得到正文中的响应近似。在固定更新步数下，若将采样噪声乘以 \\(\epsilon\\)，则在导数和三阶矩具有一致界的条件下，保留项的主导贡献是 \\(\epsilon\\) 的二次项，而余项为 \\(O(\epsilon^3)\\)。

这个计算说明了 \\(K(n,s)\\) 衡量的是什么：第 \\(s\\) 次更新加入的噪声如何影响第 \\(n\\) 次更新的 loss，其中也包括训练过程中所处状态的影响。要用带正衰减指数的幂律描述这一响应随时间的变化，还需要进一步的建模。接下来的几节将解释谱模型如何产生这样的规律，以及 LLM 实验如何检验它能否预测新 schedule 下的 loss。

</details>

<details markdown="1">
<summary><strong>推导：bias–variance 与 forcing–memory 的关系</strong></summary>

在上述 Gaussian random feature model 中，进一步假设无噪声目标可实现，label noise 独立于输入且均值为零，固定特征、输入分布以及预先给定的 learning-rate 和 batch-size schedule。这里的 \\(K_{t,s}\\) 不依赖初始误差或 label noise 方差，因此下面两个过程使用相同的 kernel。

仅在此推导中，\\(B_t\\) 表示 source bias，batch size 仍取原 schedule 的值。

**1. 去掉 label noise，保留 minibatch 采样。**保持原来的初始化，令 \\(\sigma^2=0\\)，Volterra 方程给出 clean-label SGD 的误差：

$$
B_t=F_t+\sum_{s<t}K_{t,s}B_s.
$$

所以 source bias 不只是 \\(F_t\\)，还包含 clean-label 训练中的采样效应。

**2. 去掉初始误差，保留 label noise。**从零初始预测误差出发，forcing 项为零，因此：

$$
V_t=\sum_{s<t}K_{t,s}(V_s+\sigma^2).
$$

这里的零初始误差，是指模型在训练开始时已经给出正确的无噪声预测，并不是将参数初始化为零。这个过程单独追踪 label noise 及其后续影响。

**3. 将两个递推相加。**得到

$$
B_t+V_t
=F_t+\sum_{s<t}K_{t,s}(B_s+V_s+\sigma^2).
$$

这与 \\(R_t\\) 满足相同的递推。又因为 \\(B_0=R_0\\)、\\(V_0=0\\)，且每一步只依赖之前的时刻，逐步归纳便有 \\(R_t=B_t+V_t\\)。将 \\(B_t\\) 的表达式代回，就得到正文中的两种分组。

</details>

## 每个方向都指数衰减，为什么总和会出现幂律？
{: #where-power-law-decay-comes-from}

先暂时忽略新注入的噪声。在一个二次损失中，不同方向有不同曲率。较陡的方向梯度较大，同样的参数偏差通常消除得更快；较平的方向则需要更长时间。
{: #different-directions-learn-at-different-speeds}

<figure id="fast-slow-landscape" class="research-interactive-figure curvature-landscape" data-curvature-landscape data-lang="zh">
  <a class="curvature-landscape__fallback" href="./assets/images/fast-slow-landscape.png" aria-label="放大快方向与慢方向的 landscape 示意图">
    <img src="./assets/images/fast-slow-landscape.png" alt="左图为同一二次 loss landscape 的蓝色陡截面与橙色平缓截面；右图在相同坐标尺度下比较两个方向，从相同参数偏差出发、以相同 learning rate 进行四次全梯度更新。蓝色方向的误差缩小较多，橙色方向缩小较少。" width="2271" height="1091" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;">
  </a>
  <div class="curvature-landscape__interactive" hidden></div>
  <figcaption><strong>图 2. 相同步长下，较陡的方向每次消除更大比例的误差。</strong><span class="curvature-landscape__interactive-note">粗彩线表示已走过的轨迹，空心圆表示起点。</span></figcaption>
</figure>

将一个方向的曲率记为 \\(\lambda\\)，并把学习率累加成 intrinsic time（内在时间）\\(T=\sum_{s<t}\eta_s\\)。这一方向的平方误差，在小步长近似下按 \\(e^{-2\lambda T}\\) 衰减。于是，在时刻 \\(T\\)，\\(\lambda\\) 远大于 \\(1/T\\) 的方向大多已经学会，\\(\lambda\\) 小于或接近 \\(1/T\\) 的方向仍有误差留下。Lei Wu 与合作者的 FSL 论文也用这一指数衰减因子刻画了不同特征方向的学习速度（[Li et al., 2025，式 (30)](https://proceedings.neurips.cc/paper_files/paper/2025/file/92abec9d3f278c648dfe99c8b8f35954-Paper-Conference.pdf#page=31)）。

这给出了一个移动的谱阈值：训练越久，剩余 loss 越取决于更小特征值的方向。粗略地说，我们只需问，阈值 \\(1/T\\) 以下还有多少误差权重？

<details markdown="1">
<summary><strong>推导：曲率如何决定误差衰减速度</strong></summary>

**1. 从 squared loss 到梯度。**设 \\(\phi(x)\\) 是输入 \\(x\\) 的固定特征向量，\\(y\\) 是其目标，\\(a\\) 是可训练权重。定义 population squared loss 及其 Hessian 矩阵：

$$
\mathcal L(a)=\frac12\mathbb E\!\left[(a^\top\phi(x)-y)^2\right],
\qquad
H=\mathbb E[\phi(x)\phi(x)^\top].
$$

对于极小点 \\(a_\star\\)，条件 \\(\nabla\mathcal L(a_\star)=0\\) 给出 \\(\mathbb E[\phi(x)y]=Ha_\star\\)。因此

$$
\nabla\mathcal L(a)
=\mathbb E\!\left[\phi(x)(a^\top\phi(x)-y)\right]
=H(a-a_\star).
$$

梯度就是剩余参数误差经 \\(H\\) 变换后的结果。对于固定特征下的 squared loss，这是一个精确恒等式。

**2. 从梯度到误差动力学。**先考虑不含 minibatch noise 的全梯度训练。设 learning rate 为 \\(\eta_t\\)，参数误差为 \\(e_t=a_t-a_\star\\)，更新可以写成

$$
\begin{aligned}
a_{t+1}&=a_t-\eta_t\nabla\mathcal L(a_t),\\
e_{t+1}&=e_t-\eta_tHe_t=(I-\eta_tH)e_t.
\end{aligned}
$$

设 \\((\lambda_j,u_j)\\) 构成对称矩阵 \\(H\\) 的一组标准正交特征系统，并定义 \\(\rho_{j,t}=u_j^\top e_t\\)。将更新投影到 \\(u_j\\) 上，得到

$$
\begin{aligned}
\rho_{j,t+1}
&=u_j^\top(I-\eta_tH)e_t\\
&=(1-\eta_t\lambda_j)\rho_{j,t},
\qquad Hu_j=\lambda_j u_j.
\end{aligned}
$$

沿 \\(u_j\\) 方向，梯度等于剩余误差的 \\(\lambda_j\\) 倍。因此，在小步长情形下，一次更新会消除该误差中 \\(\eta_t\lambda_j\\) 的比例。

**3. 从递推关系到学习时间尺度。**从初始误差 \\(\rho_{j,0}\\) 开始迭代，得到

$$
\rho_{j,t}
=\rho_{j,0}\prod_{s<t}(1-\eta_s\lambda_j).
$$

当 \\(\eta_s\lambda_j\ll1\\) 时，利用 \\(\log(1-x)\approx-x\\)，可以得到用 intrinsic time 表示的近似：

$$
\rho_{j,t}\approx\rho_{j,0}e^{-\lambda_jT_t},
\qquad
T_t=\sum_{s<t}\eta_s.
$$

对于 \\(\lambda_j>0\\)，用 \\(T_{\mathrm{learn},j}\\) 表示将误差幅度缩小固定倍数所需的 intrinsic time，用 \\(t_{\mathrm{learn},j}\\) 表示对应的更新次数。当 learning rate 固定为 \\(\eta\\) 时，

$$
T_{\mathrm{learn},j}\asymp\frac1{\lambda_j},
\qquad
t_{\mathrm{learn},j}\asymp\frac1{\eta\lambda_j}.
$$

特征值越大，学习时间越短；特征值越小，误差越持久。在时刻 \\(T\\)，满足 \\(\lambda_jT\gg1\\) 的模态已经大幅衰减，而满足 \\(\lambda_jT\ll1\\) 的模态仍接近初始值。

**4. 从各方向的误差到 loss。**squared loss 对应的 excess loss 为

$$
\begin{aligned}
\mathcal L(a_t)-\mathcal L(a_\star)
&=\frac12e_t^\top He_t
=\frac12\sum_j\lambda_j\rho_{j,t}^2\\
&\approx\frac12\sum_j\lambda_j\rho_{j,0}^2e^{-2\lambda_jT_t}.
\end{aligned}
$$

特征值决定衰减速度，各方向上的初始误差则决定其在 loss 中的权重。这就是为什么仅知道特征值还不够：我们还需要知道哪些方向对目标重要。SGD 中的 minibatch 采样会不断引入新误差；上面的全梯度计算单独刻画了已有误差如何衰减。

</details>

$$
\text{阈值 }x\text{ 以下的累计权重}\ \propto\ x^q\quad\Longrightarrow\quad\text{时刻 }T\text{ 的剩余响应}\ \propto\ T^{-q}.
$$

单个方向虽然指数衰减，许多不同时间尺度的方向相加，却可以形成幂律。这里重要的是累计权重，而不只是第 \\(j\\) 个特征值是否恰好满足某个幂律公式。
{: #when-do-these-learning-speeds-produce-a-power-law}

而且，forcing 与 memory 使用的权重不同。Forcing 看目标在慢方向上有多少能量；在我们的模型中，单次 memory 的谱权重与特征值的平方有关。一个方向可能几乎没有初始信号需要学习，却依然承载随机更新带来的误差。

<figure id="spectral-response-explorer" class="spectral-response research-interactive-figure" data-spectral-response data-src="./assets/data/spectral-response.json?v=20261202-eight-directions" data-lang="zh">
  <img class="spectral-response__fallback" src="./assets/images/spectral-response-static.svg?v=20261202-spectral-views" alt="32 组谱贡献按特征值大小着色，相加得到单次 memory response，并展示 T = 10 时各组的剩余权重。" loading="lazy" decoding="async">
  <div class="spectral-response__interactive" hidden></div>
  <figcaption class="spectral-response__fallback-note">小步长极限下的对角模型示例：\(W=I\)，\(\lambda_j=j^{-0.8}\)，\(\theta_j^\star=j^{-0.7}\)，共 262,144 个方向。两种响应均归一化为从 1 开始；memory 指单次注入的响应。</figcaption>
</figure>

上图把各特征方向的贡献相加，得到随时间衰减的响应。图 3 检验论文对响应衰减的预测。左图和中图分别考察 forcing 和单次注入的 memory。每幅图的浅色阶梯线累加特征值 \\(\lambda_j\le 1/T\\) 的慢方向上的权重。如果这一累计谱权重在理论适用的尺度范围内按 \\(T^{-q}\\) 衰减，对应的深色响应曲线也应具有相同的幂律指数 \\(q\\)。
{: #from-one-update-to-loss}

<figure id="rapid-target-explorer" class="rapid-target research-interactive-figure" data-rapid-target data-src="./assets/data/rapid-target-response.json?v=20261202-single-updates" data-lang="zh">
  <div class="rapid-target__fallback">
    <img src="./assets/images/main-fig2-forcing.png" alt="按目标加权的 forcing 项以快于任意负幂的速度衰减。">
    <img src="./assets/images/main-fig2-memory.png" alt="单次噪声注入的 memory 项呈现四分之三次幂的幂律尾部。">
    <img src="./assets/images/main-fig2-loss.png" alt="小 batch size 下的 SGD 风险逐渐进入由 memory 项控制的幂律尾部。">
  </div>
  <div class="rapid-target__interactive" hidden></div>
  <figcaption><strong>图 3. 累计谱权重与响应的衰减。</strong> 本例取 \(\lambda_j=j^{-0.8}\)、\(\lvert\theta_j^\star\rvert^2\propto e^{-j}\)。左图中，慢方向上的目标能量很小，橙色的累计权重和 forcing 都比任意负幂衰减得快。中图按 \(\lambda_j^2\) 加权，蓝色阶梯线与单次响应 \(k(T)\) 在图示幂律区间近似平行，斜率约为 \(-3/4\)。右图显示累积 memory 主导后期的 loss。空心点是 20 次 SGD 运行的均值。</figcaption>
</figure>

这组例子说明了一个容易被忽略的问题：观测到 loss 呈幂律，并不足以反推出它的来源。未学会的信号可以形成幂律，训练噪声的历史影响也可以形成幂律。不同机制可能给出相近的斜率，这就是仅凭总 loss 指数无法识别机制的原因。
{: #loss-slope-takeaway}

无法识别机制，会给预测后续 loss 带来更严重的问题。当学习率和 batch size 都固定时，只要训练仍处于同一幂律区间，就可以用拟合出的指数，从已有的 loss 曲线预测后续的 loss。但如果学习率或 batch size 随训练变化，就必须识别是哪种机制在主导 loss。比如，降低学习率对累积 memory 的影响远大于对 forcing 的影响。以内在时间衡量，只要 forcing 仍主导 loss，改变 schedule 就不会改变 loss 的幂律指数。而当累积 memory 主导 loss 时，不同的 schedule 可以产生截然不同的幂律指数。我们会在后文具体讨论这种影响。

反过来，幂律也不是必然的。如果只有有限个正特征值，最慢的正模态最终也会被学会，相应瞬态会转为指数衰减。若谱只在有限范围内具有尺度结构，幂律通常也只存在于相应的时间窗口。

我们的理论将移动阈值的直觉变成了分量层面的充要判据：在论文规定的大宽度、长时间极限及谱窗口条件下，forcing 或单次 memory 具有幂律尾部，当且仅当各自低频累计谱权重具有相应的渐近形式。这个结论分别针对两个分量，并不是任意总 loss 或真实 LLM 幂律的充要条件。总 loss 还要计入历史累积与反馈。

<details markdown="1">
<summary>推导：两种响应各自的低频累计谱权重</summary>

在我们的 random feature model 中，forcing 和单次 memory response 的累计权重可以明确写出来。固定特征为 \\(\phi(x)=W^\top x\\)，无噪声目标为 \\(x^\top\theta^\star\\)，输入协方差为 \\(\Lambda\\)。记 \\(\widehat\lambda_j,\widehat u_j\\) 为 \\(\Lambda^{1/2}WW^\top\Lambda^{1/2}\\) 的特征值及单位特征向量。从零输出权重出发，两种累计权重分别为

$$
\begin{aligned}
\nu_W^{\mathcal F}((0,x])
&=\sum_{0<\widehat\lambda_j\le x}
\left|\left\langle\widehat u_j,\Lambda^{1/2}\theta^\star\right\rangle\right|^2,\\
\nu_W^{\mathcal K}((0,x])
&=\sum_{0<\widehat\lambda_j\le x}\widehat\lambda_j^2.
\end{aligned}
$$

第一行累计目标在这些方向上的能量；第二行累计单次 memory response 的权重。当它们在小特征值附近呈幂律时，将对应的正指数分别记为 \\(q_{\mathcal F}\\) 和 \\(q_{\mathcal K}\\)。

我们的理论表明：在论文的大宽度、长时间极限及谱窗口条件下，forcing 和单次 memory response 呈幂律衰减，当且仅当各自的累计谱权重具有对应的幂律形式。示意地写成

$$
\begin{aligned}
\nu_W^{\mathcal F}((0,x])\propto x^{q_{\mathcal F}}
&\quad\Longleftrightarrow\quad
F_{W,>0}(T)\propto T^{-q_{\mathcal F}},\\
\nu_W^{\mathcal K}((0,x])\propto x^{q_{\mathcal K}}
&\quad\Longleftrightarrow\quad
\frac{B}{\eta^2}K_W(T)\propto T^{-q_{\mathcal K}}.
\end{aligned}
$$

这里，\\(F_{W,>0}\\) 是 forcing 高于 loss floor 的部分，\\(K_W\\) 是恒定 schedule 下的单次 memory kernel；乘以 \\(B/\eta^2\\) 是为了除去噪声注入尺度。对单次 memory response，\\(T\\) 指注入后经过的 intrinsic time。

</details>

<details id="spectral-examples-details" markdown="1">
<summary>更多例子：幂律何时成立，何时不成立</summary>

下面的六种构造对比幂律、对数修正、周期起伏和指数衰减，展示改变谱与目标会如何影响学习曲线。

<figure id="spectral-examples-explorer" class="spectral-examples rapid-target research-interactive-figure" data-spectral-examples data-src="./assets/data/spectral-examples.json?v=20261127-spectra" data-lang="zh">
  <div class="spectral-examples__fallback">
    <table aria-label="六种谱构造及其衰减规律">
      <thead><tr><th scope="col">构造</th><th scope="col">标度窗口内的表现</th></tr></thead>
      <tbody>
        <tr><th scope="row">幂律基准</th><td>loss 近似按 \(T^{-1/2}\) 衰减。</td></tr>
        <tr><th scope="row">稀疏目标</th><td>目标坐标不规则，loss 仍保持 \(T^{-1/2}\) 的衰减。</td></tr>
        <tr><th scope="row">拉伸指数谱</th><td>loss 按 \(T^{-1}(\log T)^{-2}\) 衰减，具有对数修正。</td></tr>
        <tr><th scope="row">等比间隔谱</th><td>loss 的整体阶为 \(T^{-7/4}\)，叠加有界的对数周期起伏。</td></tr>
        <tr><th scope="row">快速衰减目标</th><td>forcing 衰减快于任意负幂；SGD loss 随后进入 \(T^{-3/4}\) 的 memory 尾部。</td></tr>
        <tr><th scope="row">谱间隙</th><td>稳定、零误差底的 clean loss 呈指数衰减。</td></tr>
      </tbody>
    </table>
  </div>
  <div class="spectral-examples__interactive" hidden></div>
  <figcaption>每个响应与对应的 weighted mass 曲线共用归一化尺度；loss 曲线来自实际 minibatch SGD，图中的幂律表现限定在有限宽度的标度窗口内。</figcaption>
</figure>

</details>

## 控制学习进展和噪声注入，需要两个量
{: #how-data-and-schedules-change-loss}

现在把 schedule 放回来。普通 SGD 中，一步更新让内在时间前进 \\(\eta_t\\)，同时注入尺度为 \\(\eta_t^2/B_t\\) 的方差。两者相除，就得到每单位内在时间的注入尺度：

$$
T_t=\sum_{s<t}\eta_s,\qquad r_t=\frac{B_t}{\eta_t},\qquad \frac{\eta_t^2/B_t}{\eta_t}=\frac{1}{r_t}.
$$

\\(T\\) 记录确定性学习累计推进了多少，\\(r\\) 的倒数控制这段推进伴随多少采样噪声。固定 batch size 降低学习率，或者固定学习率增大 batch size，都会降低每单位内在时间的噪声。这一联系也与 [batch-size scaling](https://arxiv.org/abs/1711.00489) 和 [functional scaling law](https://arxiv.org/abs/2509.19189) 的研究结果一致。

这里必须匹配的是整条 \\(r(T)\\) 路径，而不只是最终的比值。两个训练方案即使最终的学习率和 batch size 相同，前期注入的噪声不同，也可能有不同的后续 loss。

用 \\(k(v)\\) 表示一次注入经过内在时间 \\(v\\) 后还剩多少影响，历史累积就有一个直观结构：

$$
\text{累积影响}\ \approx\ \int_0^T\frac{\text{时刻 }u\text{ 的噪声源}}{r(u)}\,k(T-u)\,\mathrm du.
$$

这不是给任意神经网络套上的精确公式。在可解析模型中，它来自相应稳定性与传播条件下的理论；在 LLM 中，我们用它构造一个待验证的近似响应模型。

### 记忆消退的速度决定 schedule 能做到什么
{: #three-kinds-of-memory}

假设 \\(k(v)\\) 在长时间按 \\(v^{-q_{\mathcal K}}\\) 衰减。若 \\(0<q_{\mathcal K}<1\\)，持续等强度注入的累积影响会随时间增长，称为 long memory（LM，长期记忆）；若 \\(q_{\mathcal K}>1\\)，kernel 可积，等强度注入的累积响应可以保持有限，称为 integrable memory（IM，可积记忆）。\\(q_{\mathcal K}=1\\) 是边界，对应对数累积。

对于衰减更慢的某些数据谱，memory 的总体权重还显式依赖有限宽度，不能只用一个与宽度无关的正衰减指数概括。这是 finite bulk（FB）区域。进一步比较 forcing 的衰减、其可积性与 memory 的衰减，就得到论文中的三类 LM、三类 IM 和两类 FB，也就是 \\(3+3(+2)\\) 相图。

<figure class="phase-explorer research-interactive-figure" id="phase-explorer" data-phase-explorer data-map-source="./assets/images/phase-map-paper.svg" data-source="./assets/data/phase-explorer.json?v=20261126-paired" data-lang="zh">
  <div class="phase-explorer__fallback">
    <img src="./assets/images/phase-explorer-static.svg" width="780" height="376" alt="相图与 LM1 示例：loss 由 forcing 和累积的 memory 相加而成。" loading="lazy">
  </div>
  <div class="phase-explorer__interactive" hidden></div>
  <figcaption><strong>图 4.</strong> 用响应来比较各训练区域。切换区域，可以看到同一条注入路径下，forcing 和单次扰动消退得快慢如何改变总 loss。图中的 \(q_{\mathcal F}\) 和 \(q_{\mathcal K}\) 分别描述这两种衰减。</figcaption>
</figure>

**为什么用响应指数 \\(q_{\mathcal F},q_{\mathcal K}\\)？** 在幂律随机特征模型中，\\(\alpha\\) 描述数据协方差的特征值怎样随方向编号 \\(j\\) 衰减，\\(\beta\\) 描述目标系数的大小怎样随 \\(j\\) 衰减。在 LM 和 IM 区域，这两组坐标可以互相换算。用响应指数读图，\\(q_{\mathcal F}\\) 直接给出初始误差随内在时间 \\(T\\) 衰减的幂次，\\(q_{\mathcal K}\\) 则给出一次噪声注入的影响随注入后经过的内在时间衰减的幂次。
{: #why-response-exponents}

例如，保持学习率不变，中途增大 batch size 会减少新注入的噪声。要预测随后的 loss，仍要用 \\(F(T)\\) 描述剩余的初始误差，并用 \\(k(T-u)\\) 给过去每个时刻 \\(u\\) 注入的噪声加权。即使特征值和目标系数逐项没有规则的幂律，只要它们在慢方向上的累计权重满足前文的幂律判据，两种响应仍有确定的衰减指数。因此，图 4 可以标出从 LLM 训练曲线拟合出的有效指数，无须先为 LLM 指定 \\(\alpha,\beta\\)。

<details markdown="1" id="phase-diagram-comparison">
<summary><strong>与 4+3 相图的对比</strong></summary>

两张图的横轴都是目标系数的衰减指数 \\(\beta\\)，纵轴都是数据谱的衰减参数 \\(\alpha\\)。Paquette 等人的 4+3 相图按给定算力下的最优模型宽度和可达到的 loss 来分区。我们的 3+3(+2) 相图按初始误差（forcing）和单次噪声注入（memory）在训练中如何衰减来分区。

<figure class="research-figure--phases" style="display:block;">
  <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(12px,2vw,24px);align-items:start;width:100%;max-width:780px;margin:0 auto 1rem;">
    <div><strong>4+3：计算最优区域</strong><img src="./assets/images/paquette-4-plus-3-phases.png" alt="4+3 相图中，Ib 为一个区域，IVa 和 IVb 之间有一条水平分界线。" style="display:block;width:100%;height:auto;margin:.5rem 0 0;"></div>
    <div><strong>3+3(+2)：误差传播区域</strong><img src="./assets/images/main-fig3-plrf-map.png" alt="3+3(+2) 相图把 Ib 所在范围分为 FB₁、LM₁、LM₂；IVa 和 IVb 的分界落在 LM₃ 内部。" style="display:block;width:100%;height:auto;margin:.5rem 0 0;"></div>
  </div>
  <figcaption><a href="https://proceedings.neurips.cc/paper_files/paper/2024/file/1dccfc3ee01871d05e33457c61037d59-Paper-Conference.pdf#page=3">Paquette 等人（2024），节选自图 2(a)</a> · <a href="https://arxiv.org/html/2609.40148v2#S4.F3">Wang 等人（2026），图 3</a></figcaption>
</figure>

4+3 的 Ib 区域在传播相图中分成 FB₁、LM₁ 和 LM₂。反过来，4+3 中分隔 IVa 与 IVb 的水平线 \\(\alpha=1-1/\sqrt{2}\\) 穿过 LM₃ 的内部。跨过这条线，计算最优的规律变了，误差传播仍属于同一区域。

</details>

### 退火可以减少新噪声，但不能立即清除旧噪声
{: #how-training-schedules-transform-the-response}

若后期让 \\(r(T)\\) 增长得更快，新噪声会减少。但早期已经注入的误差仍需按 \\(k(T)\\) 消退。在论文的幂律窗口及相应条件下，相对于同 schedule 的 clean-label SGD，标签噪声额外响应的衰减指数受 \\(q_{\mathcal K}\\) 限制。这就是 memory ceiling。

因此，schedule 可能保持 clean-label SGD 的下降指数，也可能让更慢的噪声响应主导，改变指数；如果额外响应不再以正幂次衰减，原来的下降幂律就被破坏。这里 clean-label SGD 仍有 minibatch noise，它的指数一般不等于 forcing 指数。

下图比较了 clean-label SGD 的 excess-loss 指数 \\(q_0\\)（描述 loss 高于其 floor 的部分按 \\(T^{-q_0}\\) 衰减）与比值增长指数 \\(\vartheta\\)（由 \\(r(T)\sim T^\vartheta\\) 定义）。clean-label SGD 仍包含 minibatch noise，因此 \\(q_0\\) 一般不等于 forcing 指数 \\(q_{\mathcal F}\\)。

<figure class="schedule-explorer research-interactive-figure" id="schedule-explorer" data-schedule-explorer data-map-source="./assets/images/schedule-map-paper.svg" data-lang="zh">
  <div class="schedule-explorer__fallback"><img src="./assets/images/main-fig4-schedule-map.png" alt="相图展示了 schedule 何时保持、改变或破坏 clean-label SGD 的幂律。" style="display:block;width:min(100%,570px);height:auto;margin-inline:auto;"></div>
  <div class="schedule-explorer__interactive" hidden></div>
  <figcaption><strong>保持、改变或破坏。</strong> 点击区域或边界选择示例，也可拖动滑条调整参数。右侧曲线为渐近示意。</figcaption>
</figure>

<details markdown="1">
<summary>图中画的是什么</summary>

三条曲线分别是 clean excess loss \\(E_0=R_0-R_{\mathrm{app}}\\)、加入 label noise 后的额外误差 \\(\Delta R=R_\sigma-R_0\\)，以及两者之和 \\(E_\sigma=E_0+\Delta R\\)。clean-label SGD 本身包含采样效应，因此 \\(E_0\\) 不是 forcing 项，\\(\Delta R\\) 也不是全部 memory。

右图采用归一化的尾部示例，取 \\(T\geq1\\)，并固定 \\(a=0.35\\)：

$$
E_0(T)=T^{-q_0},
\qquad
\Delta R(T)=
\begin{cases}
aT^{-q_{\mathcal K}}\!\left[1+q_{\mathcal K}\displaystyle\int_1^T u^{-\vartheta}\,\mathrm du\right], & \mathrm{LM},\\[6pt]
\dfrac a2\left(T^{-\vartheta}+T^{-q_{\mathcal K}}\right), & \mathrm{IM}.
\end{cases}
$$

这些示例用于展示渐近指数，不是完整的 SGD 训练轨迹。在稳定的幂律下降分支上，

$$
q_{\mathcal N}=\min\!\left\{q_{\mathcal K},\;\vartheta+\min\{q_{\mathcal K},1\}-1\right\},
\qquad q_{\mathrm{total}}=\min\{q_0,q_{\mathcal N}\}.
$$

LM 示例保留了 \\(\vartheta=1\\) 时的对数因子。两个预设分别取 \\(q_{\mathcal K}=0.65\\) 和 \\(1.45\\)，避开另一个临界值 \\(q_{\mathcal K}=1\\)。在 \\(q_{\mathcal N}=q_0\\) 处，幂律指数保留，但前导系数或慢变因子可能改变。红色边界上的额外误差不以正幂次衰减；灰区不满足统一稳定条件，因此不展示 loss 曲线。固定 \\(q_0\\) 是一个条件比较：真实 schedule 改变时，clean exponent 也可能改变。

</details>

这并不意味着只要不断减小学习率就能得到最优训练。固定 token 预算时，更小的学习率也意味着积累更少的内在时间：新噪声变小了，信号学习和旧误差消退却可能一起变慢。真正的 schedule 设计必须同时考虑这两件事。

## 回到大模型：用改变训练方案来检验机制
{: #from-theory-to-llm-pretraining}

如果上述描述抓住了真实训练中的有效结构，它应当对训练干预给出可检验的判断。我们先问，相同 \\(r(T)\\) 路径能否通过不同方式实现；再问，当路径改变时，能否预测新的曲线。

### 同一条路径，换一种实现
{: #two-implementations-of-the-same-ratio-path}

我们在 6.5B 个 OpenWebText token 上用普通 SGD 训练 300M nanoGPT。各运行共享前 80% 的 token 预算所对应的训练，再从相同 checkpoint 分支。一种实现固定 batch size、改变学习率；另一种固定学习率、改变 batch size。通过成组更新，匹配每组处理的数据量、内在时间增量和 \\(B/\eta\\)。

WSD 与 8-1-1 提供两条不同路径：前者在尾段逐渐降低学习率，后者分成两个较低学习率的阶段。对每条路径，我们各比较上述两种实现。

<figure id="matched-paths-by-clock" class="loss-figure">
  <div class="loss-figure__ylabel">验证 loss</div>
  <div class="loss-figure__panels">
    <div>
      <img src="./assets/images/figure5-step.svg" alt="以更新步数对齐时，每组深浅两条验证 loss 曲线在分叉后逐渐分开。" width="376" height="222" loading="lazy" decoding="async">
      <div class="loss-figure__xlabel">更新步数</div>
    </div>
    <div>
      <img src="./assets/images/figure5-intrinsic.svg" alt="以内在时间对齐时，每组深浅两条曲线近乎重合。" width="376" height="222" loading="lazy" decoding="async">
      <div class="loss-figure__xlabel">内在时间 <i>T</i></div>
    </div>
  </div>
  <div class="loss-figure__legend loss-figure__legend--paired">
    <span style="--swatch: var(--wsd-lr)">WSD · 调学习率，固定 batch size</span>
    <span style="--swatch: var(--wsd-batch)">WSD · 调 batch size，固定学习率</span>
    <span style="--swatch: var(--eight-lr)">8-1-1 · 调学习率，固定 batch size</span>
    <span style="--swatch: var(--eight-batch)">8-1-1 · 调 batch size，固定学习率</span>
  </div>
  <figcaption><strong>图 5.</strong> 同一条比值路径，两种实现。左图按 optimizer step 比较，右图按 intrinsic time 比较。蓝色表示 WSD，橙色表示 8-1-1。竖虚线标出共同的分叉点。</figcaption>
</figure>

[开场动画](#training-clock-animation)可以在这两种横轴之间切换。以更新步数为横轴时，配对曲线相互分离；换成内在时间后，同一条比值路径的两种实现近乎重合。但 WSD 与 8-1-1 之间仍然存在差异。也就是说，在这些运行中，改变路径会改变 loss，而只改变路径的学习率与 batch-size 实现方式，影响小得多。

### 改变路径，参数不动还能预测吗？
{: #fit-one-schedule-and-predict-another}

第二项检验更进一步。我们沿用 [Li 等人](https://arxiv.org/abs/2509.19189)的“拟合一种 schedule，再预测另一种”流程，但将噪声注入直接写成联合比值 \\(r(T)\\) 的函数，使模型也能描述固定学习率、改变 batch size 的训练。

近似模型由三部分组成：loss floor、随内在时间下降的 baseline，以及历次噪声注入留下的影响。为避免把一个长公式当成黑箱，可以先写成

$$
\begin{aligned}
\widehat L(T)&=L_\infty+f(T)+\int_0^T\frac{J(u)}{r(u)}\,k(T-u)\,\mathrm du,\\
f(T)&=A_{\mathcal F}(1+T)^{-q_{\mathcal F}},\qquad
J(u)=A_0+A_1(1+u)^{-q_{\mathcal F}},\\
k(v)&=(1+c_{\mathcal K}v)^{-q_{\mathcal K}}.
\end{aligned}
$$

\\(f\\) 描述 baseline 的下降；\\(J\\) 允许噪声源有恒定部分和随训练减弱的部分；\\(k\\) 描述一次注入的历史影响。加上 1 避免在时间原点发散。这是一个七参数的有限窗口 surrogate，参数由 loss 拟合；其中的 baseline 不是独立测得的无噪声轨迹，噪声源幅度也不必等于 baseline 的幅度。

在主要的 300M 检验中，我们固定 \\(q_{\mathcal K}=1\\)，仅用固定 batch 的 8-1-1 原始 validation loss 拟合其余六个参数。随后冻结参数，只换入已知的 WSD 路径，预测它在分叉后的 loss。拟合不使用 WSD 分叉后的观测。

开场动画展示的是同一 300M 实验的另一种拟合，七个参数全部由 8-1-1 确定；下面的误差对应固定 \\(q_{\mathcal K}=1\\) 的检验。

<figure id="fixed-memory-transfer" class="loss-figure loss-figure--transfer">
  <div class="loss-figure__panels">
    <div>
      <div class="loss-figure__title">8-1-1 拟合</div>
      <div class="loss-figure__ylabel">验证 loss</div>
      <img src="./assets/images/figure6-fit.svg" alt="8-1-1 的实测 loss 与拟合曲线在两次学习率下降处都贴近。" width="248" height="168" loading="lazy" decoding="async">
      <div class="loss-figure__xlabel">内在时间 <i>T</i></div>
      <div class="loss-figure__legend">
        <span style="--swatch: var(--fit-observed)">实测 loss</span>
        <span class="model" style="--swatch: var(--fit-model)">拟合曲线</span>
      </div>
    </div>
    <div>
      <div class="loss-figure__title">WSD 预测</div>
      <div class="loss-figure__ylabel">验证 loss</div>
      <img src="./assets/images/figure6-wsd.svg" alt="换入 WSD 后，冻结参数的预测曲线跟随实测 loss 逐渐下降。" width="248" height="168" loading="lazy" decoding="async">
      <div class="loss-figure__xlabel">内在时间 <i>T</i></div>
      <div class="loss-figure__legend">
        <span style="--swatch: var(--wsd-observed)">实测 loss</span>
        <span class="model" style="--swatch: var(--wsd-model)">冻结参数的预测</span>
      </div>
    </div>
    <div>
      <div class="loss-figure__title">记忆指数敏感性</div>
      <div class="loss-figure__ylabel">相对误差 · 对数轴</div>
      <img src="./assets/images/figure6-profile.svg" alt="三条归一化误差曲线都在记忆指数为 1 附近达到最低值。" width="248" height="168" loading="lazy" decoding="async">
      <div class="loss-figure__xlabel">记忆指数 <i>q</i><sub>𝒦</sub></div>
      <div class="loss-figure__legend">
        <span style="--swatch: var(--fit-model)">8-1-1 拟合</span>
        <span style="--swatch: var(--wsd-batch)">WSD · 调 batch size</span>
        <span style="--swatch: var(--wsd-lr)">WSD · 调学习率</span>
      </div>
    </div>
  </div>
  <figcaption><strong>图 6.</strong> 左图比较 8-1-1 的实测 loss 与拟合值，中图比较 WSD 的实测 loss 与冻结参数后的预测值。右图依次固定记忆指数，每次都只用 8-1-1 重新拟合其余参数。橙线给出 8-1-1 的拟合误差，两条蓝线给出两种 WSD 实现的尾段预测误差。每条误差曲线均除以自身在扫描范围内的最小值。</figcaption>
</figure>

8-1-1 拟合的 RMSE 为 \\(1.31\times10^{-3}\\) nats/token；固定 batch size 的 WSD 运行在分叉后尾段的预测 RMSE 为 \\(1.58\times10^{-3}\\) nats/token。前者衡量对已知曲线的描述，后者检验换 schedule 后是否还能预测。我们最关心的是后者。

这些结果支持 forcing–memory 作为有效预测结构，但没有证明 LLM 的表示被冻结，或其真实谱满足随机特征模型的假设。这里转移的是可检验的响应描述，而不是把简单模型与 LLM 直接等同。
{: #prediction-takeaway}

<details markdown="1">
<summary>互动：改变参数或学习率方案，查看预测曲线</summary>

<figure class="surrogate-parameters research-interactive-figure" id="surrogate-parameter-explorer" data-surrogate-parameters data-lang="zh" data-src="./assets/data/surrogate-parameters.json?v=h3-a0-zero">
  <div class="surrogate-parameters__mount"></div>
  <figcaption><strong>参数与 LR schedule 如何改变 surrogate。</strong>初值来自多 checkpoint SGD 实验中，124M OpenWebText 模型的 6.5B-token 8-1-1 轨迹拟合，其中 \(A_0\) 固定为零。与七参数自由拟合相比，拟合误差几乎不变：不加恒定源项，也能很好地拟合这条轨迹。图中曲线是这些参数在理想 schedule 下的计算结果，可切换总 loss、forcing（含 floor）和累积 memory；下图显示同一步数下的 LR。固定 batch size 为 16，基准 LR 初始为 0.1。图从第 1,000 步开始，但保留从第 0 步起的 memory。单条 schedule 视图中的点线显示与当前曲线有差异的初始拟合；滑条短线标出初值。</figcaption>
</figure>

</details>

<details markdown="1">
<summary>训练匹配与 surrogate 的七个参数</summary>

**训练与匹配。**初步的 30M 实验从一个已充分训练的普通 SGD checkpoint 出发，沿十一条比值路径继续训练，全部在相同的 intrinsic time 结束。在 300M 比较中，每组 learning rate／batch size 配对的运行都以若干次更新为一组，匹配数据量、intrinsic time 增量和 \\(B/\eta\\)。

**Surrogate 参数。**七个参数分别是 loss floor \\(L_\infty\\)、forcing 项幅度 \\(A_{\mathcal F}\\)、噪声源幅度 \\(A_0,A_1\\)、memory 项的时间尺度参数 \\(c_{\mathcal K}\\)，以及指数 \\(q_{\mathcal F},q_{\mathcal K}\\)。这一近似将有效响应分离为 \\(K(n,s)\approx J(T_s)k(T_n-T_s)\\)，其中 \\(J\\) 是噪声源幅度，\\(k\\) 是传播 kernel。

</details>

## 一个尚未解释的现象：记忆指数接近一
{: #why-does-the-memory-exponent-keep-landing-near-one}

如果不预先固定 \\(q_{\mathcal K}\\)，而只用 8-1-1 让七个参数自由拟合，会得到什么？当前实验中，124M 模型在 OpenWebText、FineWeb 和 peS2o 上分别给出 1.017、0.952 和 0.995；300M OpenWebText 实验给出 0.989。这些指数都接近 1。每个数据集分别训练和拟合；跨 schedule 预测时，同一数据集内沿用同一组参数。

还可以对每个指定的记忆指数重新拟合其余六个参数。下图比较三个 124M 数据集上 8-1-1 分叉后的拟合误差。要看同一个指数对跨 schedule 预测的影响，可以对照<a href="#fixed-memory-transfer">图 6</a> 中 300M 模型的两条蓝色 WSD 误差曲线。

<figure class="qk-profile research-interactive-figure" id="qk-profile-explorer" data-qk-profile data-lang="zh" data-src="./assets/data/qk-profiles-124m.json?v=near-one-005">
  <div class="qk-profile__mount"></div>
  <figcaption><strong>8-1-1 拟合对 memory exponent 的敏感性。</strong>每条橙色曲线显示 8-1-1 尾部（包含 checkpoint）log validation CE 残差的平均 Huber loss，并除以自身在所测试指数中的最小值。</figcaption>
</figure>

OpenWebText、FineWeb 和 peS2o 的 8-1-1 尾部误差分别在 \\(q_{\mathcal K}=1.020,\,0.935,\,0.985\\) 时最低，三个最优点都接近 1。

<details markdown="1">
<summary><strong>各数据集的自由拟合参数与固定指数扫描</strong></summary>

下表列出各运行在七参数自由拟合下得到的两个响应指数。

| 数据集与设置 | \\(q_{\mathcal K}\\) | \\(q_{\mathcal F}\\) |
|---|---:|---:|
| OpenWebText, 124M, 2.5B tokens | 1.017 | 0.374 |
| FineWeb sample-10BT subset, 124M, 2.5B tokens | 0.952 | 0.405 |
| peS2o V2 s2orc full text, 124M, 2.5B tokens | 0.995 | 0.365 |
| OpenWebText, 300M, 6.5B tokens | 0.989 | 0.291 |

扫描将 \\(q_{\mathcal K}\\) 在 0.4 到 1.6 之间取值，其中 0.85 到 1.15 的间隔为 0.005，其余区间为 0.025。对每个值，我们在原来的 8-1-1 拟合窗口内，最小化 log validation CE 残差的 Huber loss，Huber 阈值为 \\(10^{-3}\\)，每个记录的 evaluation 等权。

图中评估的是 8-1-1 在 checkpoint 之后的尾部，包含 checkpoint 本身。由于这只是拟合窗口的一部分，橙色曲线的最低点可以与完整拟合目标的最低点不同。按 OpenWebText、FineWeb、peS2o 的顺序，完整窗口的网格最优点分别为 \\(1.015,\,0.950,\,0.995\\)，橙色尾部误差的最优点则为 \\(1.020,\,0.935,\,0.985\\)。

每条误差曲线都除以自身在所测试网格上的最小值，因此图中比较的是误差对指数的敏感性，而不是不同数据集之间的绝对误差。

其中，原来的三个 124M 拟合在经 Huber 优化的多个初值结果中，选择 log 残差平方和最小的一组；新的固定指数扫描则按 Huber loss 选择，因此将网格最优点单独列出。这些是有限训练窗口内的 surrogate 比较，并不是对物理 kernel 指数的独立测量。

</details>

这很值得关注，因为 \\(q_{\mathcal K}=1\\) 恰好是长期记忆与可积记忆的边界。但目前只能说，有限训练窗口中的有效拟合坐标接近这个边界，不能据此认定 LLM 的真实渐近记忆指数就是 1，更不能直接反推出唯一的数据谱或目标结构。

这种接近可能与文本数据或训练动力学的共性有关，也可能受到有限窗口、参数之间的补偿以及 surrogate 形式的影响。当前的单 seed、事后拟合与预测敏感性检查，还不足以排除这些解释。下一步需要更长窗口、多个 seed，以及更直接的扰动响应实验。

优化器也是边界之一。Hybrid Muon 实验经短程校准后，使用的是 \\(\sum_t\eta_t^2\\) 和 \\(B/\eta^2\\)，而不是普通 SGD 的 \\(\sum_t\eta_t\\) 和 \\(B/\eta\\)。这是经验发现，不是本文 SGD 理论已经推导出的普适坐标。

<details markdown="1">
<summary>补充实验：三个训练语料中的 token 频率</summary>

下图比较这三个训练语料中的 token 频率。

<figure class="corpus-zipf research-interactive-figure" id="corpus-zipf-explorer" data-corpus-zipf data-lang="zh" data-src="./assets/data/corpus-zipf.json">
  <div class="corpus-zipf__mount"></div>
  <figcaption><strong>双对数坐标下的 token 频率与排名：</strong>对每个冻结的 2.5B-token 训练语料完整统计 GPT-2 token，包含文档结束标记。虚线是归一化的 1/r 参照，并非拟合曲线。</figcaption>
</figure>

<details markdown="1">
<summary><strong>Token 计数与 Zipf 参照</strong></summary>

我们完整统计冻结的 OpenWebText、FineWeb sample-10BT 和 peS2o V2 s2orc 训练语料，每份包含 2,500,000,256 个 token 位置。频率是出现次数除以该总数，包含文档结束 token；排名按出现次数从高到低排列。未出现的 token 类型不进入对数图。

参照曲线为 \\(p(r)=1/(H_V r)\\)，其中 \\(H_V=\sum_{j=1}^{V}1/j\\)，GPT-2 词表大小为 \\(V=50{,}257\\)。[计数数据与来源哈希](./assets/data/corpus-zipf.json)保留了语料的身份信息。这一比较并不能确定 memory exponent \\(q_{\mathcal K}\\)。

</details>

</details>

<details id="image-classification-and-pixel-spectrum" markdown="1">
<summary>补充实验：图像分类的 loss 与像素谱</summary>

我们也考察论文中报告的 ImageNet-32 实验。带 GroupNorm 的 ResNet-18 使用 plain SGD 从随机初始化开始训练。只用其 8-1-1 validation loss 拟合七参数 surrogate，得到 \\(q_{\mathcal F}\approx0.533\\)、\\(q_{\mathcal K}\approx1.440\\)，对应 \\(\mathrm{IM}_1\\) 区域。相较于 LLM 中接近 1 的拟合，这个 surrogate 中的 memory 消退得更快。随后保持同一组参数不变，预测 WSD 的 loss。

我们将这个拟合出的 memory exponent 与同一数据集的原始像素协方差谱比较。对 16,000 张类别均衡的训练图像，特征值在秩 16–256 内近似满足 \\(\lambda_j\propto j^{-p}\\)，其中 \\(p\approx1.318\\)。在前面的谱模型中，kernel 按特征值平方加权，因此这一谱斜率对应

$$
q_{\mathcal K}^{\mathrm{spec}}=2-\frac{1}{p}\approx1.241.
$$

<figure class="imagenet-evidence research-interactive-figure" id="imagenet-evidence-explorer" data-imagenet-evidence data-lang="zh" data-src="./assets/data/imagenet-evidence.json">
  <div class="imagenet-evidence__mount"></div>
  <figcaption><strong>ImageNet-32：论文采用的 loss 拟合与输入谱。</strong>左：实测 validation cross-entropy 与 8-1-1 surrogate 拟合，默认展示第 35–50 epoch。右：中心化的原始像素协方差谱，除以最大特征值归一化；高亮的秩区间用于拟合谱斜率。</figcaption>
</figure>

两个估计都大于 1，位于理论边界的 integrable-memory 一侧。谱换算值 \\(1.241\\) 低于 loss 拟合值 \\(1.440\\)。这里比较的是输入统计与拟合出的网络响应；原始像素协方差并不直接测量训练后 ResNet 的有效 memory kernel。

<details markdown="1">
<summary><strong>图像分类设置与论文采用的拟合流程</strong></summary>

**训练与测量。**模型采用 CIFAR-style stem 和 GroupNorm 的 ResNet-18，从随机初始化开始，在 ImageNet-32 的 1,281,167 张、共 1,000 类图像上训练。Batch size 为 128；SGD 不使用 momentum 或 weight decay。训练共 50 epochs，前 40 epochs 的 learning rate 为 0.01，接下来五个为 \\(0.01/\sqrt{10}\\)，最后五个为 0.001。图中每次测量均为同一组 5,000 张 validation 图像上的平均 cross-entropy，每类五张。WSD 共享前 40 epochs，并在最后十个 epochs 将 learning rate 从 0.01 线性降至 0.001。

**Loss 拟合。**这里使用论文采用的拟合版本。10,000 个已记录的 8-1-1 测量点中，拟合排除最早的 1,000 个点，在剩余共享前缀中按排名等距选出 3,193 个点，再保留全部 2,277 个分叉后点，共 5,470 个拟合观测。窗口从第 52,688 次更新开始，约为 epoch 5.264。不做平滑；目标为 log-CE 残差的 Huber loss，阈值为 \\(10^{-3}\\)，每个选中观测等权。Surrogate 保留从第零步开始的完整 learning-rate 与 batch-size 历史。完整训练视图包含拟合窗口之前的观测；默认视图与论文的第 35–50 epoch 展示区间一致。

拟合指数为 \\(q_{\mathcal F}=0.532638\\)、\\(q_{\mathcal K}=1.439739\\)。在选中的拟合点上，RMSE 为 0.02668 nats/image；在分叉后的 8-1-1 尾部为 0.006519。冻结所有参数后，WSD 分叉后预测的 RMSE 为 0.02033；这些 WSD 观测没有参与拟合。

**像素协方差。**我们选取 16,000 张类别均衡的训练图像，将原始 RGB 值除以 255，每张图像展平为 3,072 个坐标，各坐标中心化后按 \\(1/N\\) 计算协方差；计算该谱时不做数据增强。在预设的秩区间 16–256 内，对 log 特征值与 log 秩做普通最小二乘拟合，得到 \\(p=1.318016\\)、\\(R^2=0.99954\\)。另两个预设区间 8–128 和 32–512 分别给出 \\(p=1.285156\\) 与 \\(1.364180\\)。换算 \\(2-1/p\\) 使用谱模型中按特征值平方加权的 kernel。[绘图数据与来源哈希](./assets/data/imagenet-evidence.json)记录了论文采用的拟合版本、选中的拟合点与谱计算。

</details>

</details>

## 从解释曲线到检验预测
{: #from-explanation-to-prediction}

幂律为训练提供了有用的压缩描述，却不能单独告诉我们误差来自哪里，也不能保证换一种训练方案后仍沿着原来的曲线前进。

这项工作的尝试是把问题往前推进一步：在可解析模型中，识别信号衰减和噪声记忆何时形成幂律；再用内在时间与比值路径描述 schedule 的作用；最后让这套描述接受跨 schedule 预测的检验。

开头的问题因此有了一个有限但具体的回答：在我们测试的 LLM 训练中，只用一种 schedule 的 loss 拟合响应模型，确实能够预测另一种 schedule 的后续轨迹。它离任意模型、任意优化器下的可靠训练设计还有距离，但提供了一个可继续检验的方向。

我们希望学习曲线理论最终能帮助回答的，是训练下一步该怎样改变，以及改变之后会发生什么。幂律是理解这件事的起点，而不是终点。

## 论文、代码与延伸阅读
{: #further-reading}

本文基于 Yichen Wang、Fanghui Liu 与 Yudong Chen 合作的 [*From Spectra to Joint Schedules in LLM Pre-training: 3+3(+2) Scaling-Law Regimes*](https://arxiv.org/abs/2609.40148)。[论文代码与实验](https://github.com/yichenblue/spectra-to-schedules-in-pretraining)。

- [Paquette et al. (2024), *4+3 Phases of Compute-Optimal Neural Scaling Laws*](https://proceedings.neurips.cc/paper_files/paper/2024/hash/1dccfc3ee01871d05e33457c61037d59-Abstract-Conference.html)。可解析谱模型与计算最优相图。
- [Hu et al. (2024), *MiniCPM*](https://arxiv.org/abs/2404.06395)。WSD 与学习率衰减阶段的 loss 响应。
- [Smith et al. (2018), *Don’t Decay the Learning Rate, Increase the Batch Size*](https://arxiv.org/abs/1711.00489)。
- [Li et al. (2025), *Functional Scaling Laws in Kernel Regression: Loss Dynamics and Learning Rate Schedules*](https://arxiv.org/abs/2509.19189)。

背景阅读见 [Kaplan et al. (2020)](https://arxiv.org/abs/2001.08361) 和 [Hoffmann et al. (2022)](https://arxiv.org/abs/2203.15556)。
