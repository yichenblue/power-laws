---
layout: single
title: "学习曲线何时遵循幂律？"
date: 2026-09-28
permalink: /posts/power-laws/zh/
redirect_from:
  - /posts/when-do-learning-curves-follow-power-laws/zh/
lang: zh-CN
locale: zh-CN
date_format: "%Y年%m月%d日"
excerpt: "幂律学习曲线从何而来，训练 schedule 如何改变它，以及一个能跨 schedule 预测 LLM loss 的响应模型。"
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
  main_minutes: 26
  optional_minutes: 17
  navigation_label: 文章导航
  sections_label: 文章章节
  title: 本文目录
  overview_label: 概览
  sections:
    - title: "1. 幂律衰减的来源"
      id: where-power-law-decay-comes-from
      subsections:
        - title: SGD 噪声如何影响后续 loss
          id: why-sgd-has-memory
        - title: 曲率决定各方向的误差衰减速度
          id: different-directions-learn-at-different-speeds
        - title: 指数衰减如何叠加成幂律
          id: when-do-these-learning-speeds-produce-a-power-law
    - title: "2. 数据和训练 schedule 如何改变 loss"
      id: how-data-and-schedules-change-loss
      subsections:
        - title: 噪声影响的衰减与累积
          id: three-kinds-of-memory
        - title: Learning rate 与 batch size 如何改变 loss
          id: how-training-schedules-transform-the-response
    - title: "3. 语言模型与图像分类实验"
      id: from-theory-to-llm-pretraining
      subsections:
        - title: 降低 learning rate 与增大 batch size 的对比
          id: two-implementations-of-the-same-ratio-path
        - title: 拟合 8-1-1，预测 WSD
          id: fit-one-schedule-and-predict-another
        - title: 拟合出的 memory exponent 接近 1
          id: why-does-the-memory-exponent-keep-landing-near-one
        - title: "图像分类：loss 拟合与像素谱"
          id: image-classification-and-pixel-spectrum
    - title: 延伸阅读
      id: further-reading
toc: true
toc_sticky: true
classes: wide
header:
  teaser: /images/power-laws-have-a-clock/main-fig2-loss.png
---

[论文（arXiv）](https://arxiv.org/abs/2609.40148) · [代码（GitHub）](https://github.com/yichenblue/spectra-to-schedules-in-pretraining) · [English](./index.html)
{: .research-links}

我们（部分地）给出了幂律 scaling law 成立的充要条件，指出 intrinsic time 以及 batch size 与 learning rate 的比值可以调控这些规律，并在 300M nano-GPT 的训练中成功预测了 loss 曲线。这也展示了一个简单模型如何为 LLM 预训练提供思路。
{: .research-lead}

我们用普通 SGD 在 OpenWebText 上训练一个 300M 参数的 nanoGPT。前 52 亿个 token 占总预算的 80%，学习率固定为 0.005，每步用 16 条序列。图中的灰线是这段共同训练的末尾。随后，我们从同一个 checkpoint 分出四条训练轨迹。每个分支都按相同顺序读完剩余的 13 亿个 token，并在同一组 1,024 条验证序列上测量 loss。
{: #training-clock-setup}

**四条曲线分别代表什么？** 两种 schedule 共用前 80% 的恒定学习率。8-1-1 在 80% 和 90% 处各降一次学习率，后两段各占 token 预算的 10%。WSD（warmup–stable–decay）在最后 20% 按指数逐渐降低学习率，实验中用离散档位实现。对每种方式，我们又训练一个配对分支，固定学习率，逐段增大 batch size。

| Schedule | LR 分支 · 实线 | Batch 分支 · 短虚线 |
|---|---|---|
| 8-1-1 · 橙色 | 固定 batch 为 16，分两段降低 LR | 固定 LR 为 0.005，增大 batch 以匹配这两段 |
| WSD · 蓝色 | 固定 batch 为 16，逐渐降低 LR | 固定 LR 为 0.005，逐渐增大 batch |

每一对分支匹配的是 batch size 与学习率的比值 \\(r=B/\\eta\\)。LR 分支把学习率降到原来的 \\(1/g\\)，Batch 分支就把 batch size 增至原来的 \\(g\\) 倍。例如，当 LR 分支降到 0.0005 时，它用 batch 16 连走十步。配对分支保持 LR 为 0.005，用 batch 160 走一步。两边读过相同的 160 条序列，\\(B/\\eta\\) 都是 32,000，累计学习率（intrinsic time）也都增加了 0.005。这样，即使两条轨迹已经用过相同的数据，横轴 **Step** 上的更新次数也不同。切到 **Intrinsic time** 后，就能在相同的 \\(T_t=\\sum_{s<t}\\eta_s\\) 下比较原来的 validation loss。

<figure id="training-clock-animation" class="research-interactive-figure">
  <div data-training-clock data-clock-src="./assets/data/training-clock.json" data-lang="zh">
    <img class="training-clock__fallback" src="./assets/images/training-clock-static.svg" alt="Intrinsic time 下的 WSD 与 8-1-1 配对曲线；选择阶段可以对比时钟、拟合和冻结参数后的预测。" width="800" height="460" loading="eager" fetchpriority="high" decoding="async">
  </div>
  <figcaption>换成 intrinsic time 后，同色的两条实测曲线接近重合，蓝色与橙色仍然分开。随后出现的长虚线检验另一个问题。我们只用橙色的固定 batch 8-1-1 轨迹拟合论文中的 reparameterized FSL surrogate，再冻结全部七个参数，输入 WSD schedule。蓝色长虚线就是模型对 WSD 的预测，拟合时没有使用 WSD 分支的 loss。这沿用了 <a href="https://arxiv.org/html/2509.19189v4#S6.SS2">Li et al. (2025)</a> 拟合一种 schedule、预测另一种的检验方法。</figcaption>
</figure>

Scaling law 描述了语言模型的 loss 如何随模型规模、训练数据量和计算量变化。在许多实验中，这些关系可以用幂律近似描述。借助这些规律，我们可以估计扩大训练规模能带来多少收益，并在有限的计算预算下决定模型该做多大、该训练多少 token。

在每个计算预算下，对不同规模模型的训练所能达到的 loss 取最小值，就得到 compute-optimal frontier。要理解它何时遵循幂律、何时不遵循，需要先研究构成它的单模型训练曲线：模型和数据固定后，loss 在什么条件下呈幂律下降，训练 schedule 又怎样改变这一规律。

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

我们要回答的问题是：loss 何时呈幂律下降，幂律为什么会出现（[Liu and Gore (2026)](https://arxiv.org/abs/2606.25008)），以及数据与任务结构和训练 schedule 如何共同影响它的指数（[Maloney et al. (2022)](https://arxiv.org/abs/2210.16859)）。要回答这些问题，我们从随机梯度下降（SGD）的更新过程看起。

## 1. 幂律衰减的来源
{: #where-power-law-decay-comes-from}

### SGD 噪声如何影响后续 loss
{: #why-sgd-has-memory}

SGD 用 minibatch 估计梯度。与使用全梯度相比，采样误差会给参数带来随机扰动；后续更新从这些改变后的参数继续，因此，一次扰动对 loss 的影响可能持续多步。

对于模型 \\(f_\theta\\)，设其训练目标为 \\(\mathcal L\\)，记 \\(\eta_t\\) 为 learning rate，\\(B_t\\) 为 batch size，\\(\xi_t\\) 为 minibatch 梯度误差。每次使用新采样的独立同分布样本时，SGD 可写为

$$
\theta_{t+1}
=\theta_t-\eta_t\nabla\mathcal L(\theta_t)-\eta_t\xi_t,
\qquad
\mathbb E_t[\xi_t]=0,
\qquad
\operatorname{Cov}_t(\xi_t)=\frac{\Sigma(\theta_t)}{B_t}.
$$

这里的期望以训练历史为条件，\\(\Sigma\\) 是单样本梯度协方差。因此，参数扰动 \\(-\eta_t\xi_t\\) 的方差尺度为 \\(\eta_t^2/B_t\\)：减小 learning rate 或增大 batch size，都能减小扰动。对于后续 loss 而言，关键是之后的更新如何传播这一扰动。

小噪声展开让我们可以把这些影响加起来。记 \\(F(n)\\) 为无噪声的 validation loss，\\(K(n,s)\\) 为在第 \\(n\\) 次更新时对第 \\(s\\) 次更新注入噪声的响应：

$$
\mathbb E L_{\mathrm{val}}(\theta_n)
\approx
\underbrace{F(n)}_{\text{baseline learning}}
+\sum_{s<n}
\underbrace{\frac{\eta_s^2}{B_s}}_{\text{injected variance scale}}
\underbrace{K(n,s)}_{\text{effect on the final loss}}.
$$

第一项对应从相同初始化出发、采用相同 learning-rate schedule 的全梯度更新；求和项汇总了 minibatch noise 的影响。这是 **forcing–memory 分解**的起点。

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

在我们的 Gaussian random feature model 中，特征固定、输出权重可训练，并使用 squared loss。SGD 相对于无噪声目标的期望平方预测误差 \\(R_t\\) 满足如下精确递推：

$$
R_t=F_t+\sum_{s<t}K_{t,s}\bigl(R_s+\sigma^2\bigr).
$$

\\(F_t\\) 描述初始误差的传播，历史求和项描述训练噪声的累积影响。第 \\(s\\) 步的剩余预测误差 \\(R_s\\) 和 label noise 方差 \\(\sigma^2\\) 共同提供噪声来源，而 \\(K_{t,s}\\) 描述这些噪声对第 \\(t\\) 步 loss 的影响。

**bias–variance 提供了对同一动力学的另一种分组方式。**考虑模型能够表示无噪声目标的情形，并假设 label noise 独立于输入且均值为零。沿用 [Zou et al. (2021)](https://arxiv.org/html/2103.12692v3#S4.SS2) 按误差来源作出的分解，用 \\(B_t\\) 表示 clean-label SGD 所产生的误差，用 \\(V_t\\) 表示从零初始误差出发、由 label noise 驱动的误差。仅在这段比较中，\\(B_t\\) 表示 bias，而非 batch size。在每一步，

$$
\begin{aligned}
R_t
&=\underbrace{F_t+\sum_{s<t}K_{t,s}B_s}_{\text{source bias }B_t}
+\underbrace{\sum_{s<t}K_{t,s}(V_s+\sigma^2)}_{\text{source variance }V_t}\\[6pt]
&=\underbrace{F_t}_{\text{forcing}}
+\underbrace{\sum_{s<t}K_{t,s}(B_s+V_s+\sigma^2)}_{\text{memory}}.
\end{aligned}
$$

第一行区分误差的来源：是初始误差及其采样效应，还是 label noise 及其后续效应。第二行则将 forcing 项与累积的历史影响分开。尤其是，\\(\sum_{s<t}K_{t,s}B_s\\) 在第一行中属于 bias，在第二行中却属于 memory 项。使用干净标签会令 \\(V_t=0\\)，但不会消除这部分 memory 项。这两种分解只是对同一组效应作了不同的归类；memory 项并不等同于 label-noise variance。

<details markdown="1">
<summary><strong>推导：bias–variance 与 forcing–memory 的关系</strong></summary>

沿用正文中的 Gaussian random feature model、可实现目标和 label noise 假设，固定特征、输入分布以及预先给定的 learning-rate 和 batch-size schedule。这里的 \\(K_{t,s}\\) 不依赖初始误差或 label noise 方差，因此下面两个过程使用相同的 kernel。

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

这些分解说明了 loss 中包含哪些效应，却还没有解释它们如何随时间衰减。要理解幂律从何而来，我们需要进一步看各个方向上的误差以多快的速度消退。

### 曲率决定各方向的误差衰减速度
{: #different-directions-learn-at-different-speeds}

沿用前面的模型 \\(f_a(x)=a^\top\phi(x)\\)，其中 \\(\phi\\) 为固定特征，\\(a\\) 为可训练权重。我们可以显式计算各方向上的误差消退速度，[Paquette et al. (2024)](https://proceedings.neurips.cc/paper_files/paper/2024/hash/1dccfc3ee01871d05e33457c61037d59-Abstract-Conference.html) 对计算最优缩放的分析就采用了这一思路。

这种速度差异可以从 loss landscape 的形状看出来：沿 Hessian 的不同特征向量方向看，loss 可以有不同的曲率。下图左侧展示了一个二次 loss 的示意：蓝色方向较陡，橙色方向较平缓。

<figure id="fast-slow-landscape" class="research-interactive-figure curvature-landscape" data-curvature-landscape data-lang="zh">
  <a class="curvature-landscape__fallback" href="./assets/images/fast-slow-landscape.png" aria-label="放大快方向与慢方向的 landscape 示意图">
    <img src="./assets/images/fast-slow-landscape.png" alt="左图为同一二次 loss landscape 的蓝色陡截面与橙色平缓截面；右图在相同坐标尺度下比较两个方向，从相同参数偏差出发、以相同 learning rate 进行四次全梯度更新。蓝色方向的误差缩小较多，橙色方向缩小较少。" width="2271" height="1091" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;">
  </a>
  <div class="curvature-landscape__interactive" hidden></div>
  <figcaption><strong>相同步长下，较陡的方向每次消除更大比例的误差。</strong><span class="curvature-landscape__interactive-note">粗彩线表示已走过的轨迹，空心圆表示起点。</span></figcaption>
</figure>

右图将这两个方向的截面放在同一坐标系中，横轴表示参数偏差，纵轴表示该方向的 loss 贡献。两者从相同大小的参数偏差出发，使用相同的 learning rate。推进更新步数，就能看到蓝色方向比橙色方向更快接近最低点。

为什么会有这样的差别？记第 \\(j\\) 个方向上的参数误差为 \\(\rho_j\\)，对应的 Hessian 特征值为 \\(\lambda_j\\)。这一方向的 loss 贡献为 \\(\frac12\lambda_j\rho_j^2\\)，梯度分量则为 \\(\lambda_j\rho_j\\)。因此，对于同样的参数偏差，正特征值越大，landscape 越陡，产生的梯度也越大。在相同且足够小的 learning rate 下，每次更新便能消除更大比例的误差。因此，我们将误差消退较快的方向简称为“快方向”，消退较慢的方向简称为“慢方向”。

用 \\(\rho_{j,t}\\) 表示第 \\(t\\) 步在这一方向上的参数误差。反复进行全梯度更新，在小步长近似下，

$$
\rho_{j,t}\approx\rho_{j,0}e^{-\lambda_jT_t},
\qquad
T_t=\sum_{s<t}\eta_s.
$$

这里的时钟 \\(T_t\\) 称为 **intrinsic time**。将某一方向的误差缩小到原来的固定比例，所需的 intrinsic time 与 \\(1/\lambda_j\\) 成正比。

loss 是各个方向上平方误差的加权和。如果某个方向上的初始误差几乎为零，即使这个方向学得很慢，它对 loss 的贡献也很小。学习速度和对 loss 的重要性，是两回事。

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

### 指数衰减如何叠加成幂律
{: #when-do-these-learning-speeds-produce-a-power-law}

在恒定且稳定的 schedule 下，各方向的贡献近似按 \\(e^{-2\lambda T}\\) 衰减。到时刻 \\(T\\)，大特征值方向的贡献已大幅减弱，因此剩余响应主要取决于特征值在 \\(1/T\\) 附近及以下的累计权重。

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

直观上，累计权重随阈值按某个幂次变化，而训练将这个阈值降到约 \\(1/T\\)，于是同一个指数出现在时间上的衰减规律中。对有限模型，这种幂律可以出现在一个很长的中间时间区间，而不是无限持续。

下图展示各方向的指数衰减如何相加，形成 forcing 或单次 memory response。

<figure id="spectral-response-explorer" class="spectral-response research-interactive-figure" data-spectral-response data-src="./assets/data/spectral-response.json?v=response-hues" data-lang="zh">
  <img class="spectral-response__fallback" src="./assets/images/spectral-response-static.svg?v=response-hues" alt="32 组谱贡献按特征值大小着色，相加得到单次 memory response，并展示 T = 10 时各组的剩余权重。" loading="lazy" decoding="async">
  <div class="spectral-response__interactive" hidden></div>
  <figcaption class="spectral-response__fallback-note">小步长极限下的对角模型示例：\(W=I\)，\(\lambda_j=j^{-0.8}\)，\(\theta_j^\star=j^{-0.7}\)，共 262,144 个方向。两种响应均归一化为从 1 开始；memory 指单次注入的响应。</figcaption>
</figure>

下面的实验采用相同的谱衰减，

$$
\lambda_j=j^{-0.8}.
$$

但将目标改为快速衰减的系数 \\(\lvert\theta_j^\star\rvert^2\propto e^{-j}\\)。因此，特征值越小的方向，目标在其中的分量也越小。它们虽然消除误差很慢，却几乎没有初始信号需要学习；minibatch 采样仍然可能在这些方向上引入误差。

<figure id="rapid-target-explorer" class="rapid-target research-interactive-figure" data-rapid-target data-src="./assets/data/rapid-target-response.json?v=20261126" data-lang="zh">
  <div class="rapid-target__fallback">
    <img src="./assets/images/main-fig2-forcing.png" alt="按目标加权的 forcing 项以快于任意负幂的速度衰减。">
    <img src="./assets/images/main-fig2-memory.png" alt="单次噪声注入的 memory 项呈现四分之三次幂的幂律尾部。">
    <img src="./assets/images/main-fig2-loss.png" alt="小 batch size 下的 SGD 风险逐渐进入由 memory 项控制的幂律尾部。">
  </div>
  <div class="rapid-target__interactive" hidden></div>
  <figcaption><strong>响应与 weighted mass 的衰减规律相对应。</strong>左：forcing 与其 weighted mass 快速衰减。中：单次 memory response 与其 weighted mass 都具有接近 \(T^{-3/4}\) 的尾部。右：SGD loss 最终沿着这一尾部下降。</figcaption>
</figure>

右侧的 loss 图展示了两者如何影响实际 SGD loss：前期下降主要跟随 forcing，后期则进入由采样噪声的历史影响控制的幂律区间。**同一组特征值，并不意味着 forcing 和 memory 必须具有相同的下降规律。**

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

幂律指数告诉我们 loss 下降得多快，却不能单独说明剩余误差从哪里来。初始误差的缓慢消退和训练噪声的长期影响，都可能形成幂律尾部。解释一条学习曲线，需要区分这两部分，而不只是拟合它们相加后的指数。
{: .research-takeaway #loss-slope-takeaway}

上述充要关系分别适用于 forcing 和单次 memory response，并不直接给出总 loss 的指数。要得到整条 SGD loss 曲线，还需要把历次噪声注入的影响累积起来。

## 2. 数据和训练 schedule 如何改变 loss
{: #how-data-and-schedules-change-loss}

### 噪声影响的衰减与累积
{: #three-kinds-of-memory}

以 intrinsic time 计，用 \\(k(v)\\) 表示经过延迟 \\(v\\) 后的归一化 memory response：对于作为参照的恒定 schedule，\\(k(T)=(B/\eta^2)K_W(T)\\)。噪声注入强度单独给出。为了只看响应本身，先考虑每单位 intrinsic time 都注入相同强度噪声的参考情形。若 \\(k(v)\asymp(1+v)^{-q_{\mathcal K}}\\)，到 \\(T\\) 时刻各次注入留下的影响相加，量级为

$$
\int_0^T k(v)\,\mathrm dv
\asymp
\begin{cases}
T^{1-q_{\mathcal K}}, & 0<q_{\mathcal K}<1 \quad(\mathrm{LM}),\\
\log T, & q_{\mathcal K}=1,\\
1, & q_{\mathcal K}>1 \quad(\mathrm{IM}).
\end{cases}
$$

- **Long memory（LM）：**单次影响虽然在消退，但消退得不够快，持续注入会让累积响应继续增长。上一节的 \\(q_{\mathcal K}=3/4\\) 就属于这一类，等强度注入的累积响应按 \\(T^{1/4}\\) 增长。
- **Integrable memory（IM）：**单次影响消退得足够快，即使持续注入，累积响应也可以趋于有限值。

在边界 \\(q_{\mathcal K}=1\\) 处，累积响应按对数增长。

为了比较不同数据与目标对应的响应，接下来让目标系数也按幂律衰减：

$$
\lambda_j=j^{-2\alpha},
\qquad
|\theta_j^\star|=j^{-\beta}.
$$

这里 \\(\lambda_j\\) 是按顺序排列的数据协方差特征值，\\(\theta_j^\star\\) 是对应的目标系数。\\(\alpha\\) 越大，谱越陡；\\(\beta\\) 越大，目标在慢方向上的权重越小。

在目标能量有限的 LM/IM 区域内，利用上一节的累计谱权重判据，目标相关的 forcing 项与单次 memory response 对应的指数为

$$
q_{\mathcal F}=\frac{2\alpha+2\beta-1}{2\alpha},
\qquad
q_{\mathcal K}=2-\frac{1}{2\alpha}.
$$

当谱衰减得更慢，即 \\(0<\alpha<1/4\\) 时，单次 memory response 的权重 \\(\lambda_j^2\\) 在大量小特征值方向上累加后，仍然会随模型宽度增长。此时，宽度不只是决定幂律在什么时候结束，还直接影响 memory response 本身。这就是 **finite bulk（FB）**：它不能只用一个与宽度无关的正衰减指数来概括。

下面固定同一条衰减的注入因子来比较各区。可以先切换 LM₁ 和 IM₁：它们的 forcing 完全相同，loss 的差别来自噪声影响消退得快慢。

<figure class="phase-explorer research-interactive-figure" id="phase-explorer" data-phase-explorer data-map-source="./assets/images/phase-map-paper.svg" data-source="./assets/data/phase-explorer.json?v=20261126-paired" data-lang="zh">
  <div class="phase-explorer__fallback">
    <img src="./assets/images/phase-explorer-static.svg" width="780" height="376" alt="相图与 LM1 示例：loss 由 forcing 和累积的 memory 相加而成。" loading="lazy">
  </div>
  <div class="phase-explorer__interactive" hidden></div>
  <figcaption><strong>响应如何塑造 loss。</strong>理想化 surrogate，各区使用相同的幅度、噪声水平和注入因子。Loss 视图展示 \(R=F+M\)；响应视图展示 \(F\) 与单次注入的 kernel \(k\)，或它们的时间积分。</figcaption>
</figure>

<details markdown="1">
<summary><strong>模型设置与原始相图</strong></summary>

各区固定 \\(F(0)=k(0)=1\\)、label noise 方差 \\(\sigma^2=1\\)，使用同一条注入因子 \\((1+u)^{-2}\\)：

$$
F(T)=(1+T)^{-q_{\mathcal F}},\qquad
R(T)=F(T)+\underbrace{\frac14\int_0^T k(T-u)\frac{R(u)+1}{(1+u)^2}\,\mathrm du}_{M(T)}.
$$

LM、IM 及边界示例使用 \\(k(v)=(1+v)^{-q_{\mathcal K}}\\)，FB 示例使用 \\(k(v)=e^{-v/10^6}\\)。LM 行固定 \\(q_{\mathcal K}=0.65\\)，IM 行固定 \\(q_{\mathcal K}=1.45\\)。LM₁、LLM 点和 IM₁ 共用 \\(q_{\mathcal F}=0.35\\)；LM₃ 和 IM₃ 共用 \\(q_{\mathcal F}=1.85\\)。这里省略了有限宽度 loss floor 和 feature-distortion 项；“LLM” 点是示例参数，并非实测训练曲线。

原论文的两张相图分别使用响应指数和谱、目标参数来表示这些区域。

<figure class="research-figure--phases" style="display:block;">
  <div style="display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:clamp(12px,2vw,24px);align-items:center;width:100%;max-width:680px;margin:0 auto 1rem;">
    <img src="./assets/images/main-fig1-response-map.png" alt="在 forcing–memory 响应坐标中表示的 long memory、integrable memory 和 finite bulk 区域。" style="display:block;width:100%;height:auto;margin:0;">
    <img src="./assets/images/main-fig3-plrf-map.png" alt="在幂律 random feature model 的谱与目标参数坐标中表示的对应传播区域。" style="display:block;width:100%;height:auto;margin:0;">
  </div>
  <figcaption><strong>两种坐标系下的记忆区域。</strong>左：响应指数。右：谱与目标参数，其中 FB 单独展示。红色带状区域标出 LLM 拟合结果，它们靠近 LM/IM 边界 \(q_{\mathcal K}=1\)。</figcaption>
</figure>

先看左图的水平实线：它在 \\(q_{\mathcal K}=1\\) 处把 LM 与 IM 分开，对应上面积分的两种行为。右图把这一分界对应到谱的衰减速度 \\(\alpha=1/2\\)；FB 则单独占据 \\(\alpha<1/4\\) 的区域。

更细的区域比较目标相关的 forcing 衰减项与单次响应的衰减速度，以及前者的时间积分是否有限。左图中的斜虚线对应 \\(q_{\mathcal F}=q_{\mathcal K}\\)，竖虚线对应 \\(q_{\mathcal F}=1\\)。

</details>

这组比较固定了注入因子；接下来再看 learning rate 和 batch size 如何改变它。

### Learning rate 与 batch size 如何改变 loss
{: #how-training-schedules-transform-the-response}

改变噪声注入的强度，可以改变 loss 曲线的形状。在我们自己的多 checkpoint 8-1-1 实验中，从同一条训练主线的不同 checkpoint 开始衰减 learning rate，都会看到 loss 曲线向下转折。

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

为什么减小更新步长，loss 反而下降得更快？这些向下的拐点看起来像是模型学得更快了，但减少随机更新造成的误差同样会降低 loss。如果退火确实有帮助，为什么不能用更激进的 schedule 让 loss 不断加速下降？

要区分这两种效应，我们从普通 SGD 出发，回到 intrinsic time。降低 learning rate 既会缩短全梯度更新的步长，也会减小更新噪声；增大 batch size 则能在不缩短这一步长的情况下减小噪声。对应的时钟以及 batch size 与 learning rate 的比值为

$$
T_t=\sum_{s<t}\eta_s,
\qquad
r_t=\frac{B_t}{\eta_t}.
$$

一次更新让时钟前进 \\(\eta_t\\)，并注入尺度为 \\(\eta_t^2/B_t\\) 的方差。除以这次推进的时间，就得到每单位 intrinsic time 的噪声尺度：

$$
\frac{\eta_t^2/B_t}{\eta_t}
=\frac{\eta_t}{B_t}
=\frac{1}{r_t}.
$$

\\(T_t\\) 记录前文的确定性学习过程推进了多少，\\(1/r_t\\) 则描述每单位推进伴随的噪声尺度。用 \\(r(T)\\) 表示沿这一时钟变化的比值，就能把这两种效应分开。

步长变小后，loss 仍可能暂时下降得更快，因为旧误差在消退的同时，新噪声也在不断产生误差。固定 batch size 时，降低 learning rate 既减少每一步推进的 intrinsic time，也减少新噪声对 loss 下降的抵消。如果降噪的收益超过推进变慢的代价，就可能出现前面 8-1-1 分支的陡降；这并不说明模型学习信号的速度加快了。

这种区分也出现在 [Li et al. (2025)](https://arxiv.org/html/2509.19189v4#S3) 的 functional scaling law（FSL） 中：他们在 kernel regression 中用 intrinsic time 描述训练进程，用 learning rate 与 batch size 的比值控制噪声注入，再通过 forgetting kernel 追踪噪声对后续 loss 的影响。

这将增大 batch size 与衰减 learning rate 联系了起来（[Smith et al. (2018)](https://arxiv.org/abs/1711.00489)）：两者都会降低每单位 intrinsic time 的噪声。由于先前的噪声仍可能影响 loss，我们必须匹配整个比值路径，而不仅是它的终值。

上面的可视化在各区使用同一条注入因子。现在让训练 schedule 决定这条包络，而每次注入留到终点的影响仍由 kernel 加权。回到幂律 random feature model，在 LM/IM 的稳定 schedule 下，计入噪声反馈后，可用下面的量级关系描述预测风险：

$$
R(T)\asymp
F(T)+
\int_0^T
\frac{F(u)+\sigma^2}{r(u)}
\,k(T-u)\,\mathrm du.
$$

这里，\\(R\\) 是预测风险，\\(F\\) 是 random feature model 的 forcing 项，其中包含有限宽度带来的 loss floor；\\(\asymp\\) 允许相差乘法常数。

对于过去的某个时刻 \\(u\\)，\\(F(u)+\sigma^2\\) 在这一量级关系中表示剩余预测误差和 label noise 提供的噪声来源。除以 \\(r(u)\\)，是让 schedule 调整当时每单位 intrinsic time 的注入强度；再乘以 \\(k(T-u)\\)，就得到它对终点 \\(T\\) 的贡献。即使没有 label noise，剩余预测误差仍会产生 minibatch noise，因此积分项不会随 \\(\sigma^2=0\\) 一起消失。

相对同一 schedule 下的 clean-label SGD，label noise 会带来额外 loss。在上述幂律区间内，即使后续注入被压得很小，早期噪声仍会留下按 \\(k(T)\sim T^{-q_{\mathcal K}}\\) 衰减的尾部。因此，额外 loss 的下降指数不会超过 \\(q_{\mathcal K}\\)，这就是 **memory ceiling**。

更激进的退火不能保证 loss 持续加速下降，因为它受到两种限制。首先，减少新噪声不会立即清除早期噪声：上面的 memory ceiling 限制了这部分额外 loss 在 intrinsic time 下的幂律指数，而不是图中按 token 计的短期下降速度。其次，更快地降低 learning rate 也会减慢时钟：固定 batch size 和 token 预算时，积累的 intrinsic time 更少，信号学习和旧误差消退的进展也更少。因此，退火能够减少新误差，却不能跳过旧误差的消退过程；过强的退火还会拖慢这一过程。

当单次 memory response 和比值增长都服从幂律时，将额外 loss 与 clean-label SGD 的 excess loss 比较，会得到三种结果：

- **破坏：**额外 loss 不以正幂次衰减。
- **改变：**额外 loss 比 clean-label SGD 的 excess loss 衰减得更慢，从而决定一个新的指数。
- **保持：**额外 loss 的衰减至少同样快，因此 clean-label SGD 的指数保持不变。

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

固定 \\(q_0\\)，沿水平方向向右移动，也就是增大 \\(\vartheta\\)。如果 \\(q_0<q_{\mathcal K}\\)，我们最终会从**改变**区域进入**保持**区域：此时额外 loss 的衰减速度至少与 clean-label SGD 的 excess loss 一样快。如果 \\(q_0>q_{\mathcal K}\\)，无论向右移动多远，这条水平线始终在 memory ceiling 之上。额外 loss 的衰减指数以 \\(q_{\mathcal K}\\) 为上限，因此更激进地抑制噪声，也无法恢复 clean-label SGD 的指数。

## 3. 语言模型与图像分类实验
{: #from-theory-to-llm-pretraining}

前面的分析将 schedule 的作用分成了两部分：intrinsic time 记录学习过程推进了多少，\\(r(T)\\) 控制沿途的噪声注入。对于表示不断变化的 LLM，这两个量是否仍然有用？我们先比较同一条比值路径的不同实现，再检验改变这条路径后，能否预测新的 loss 曲线。最后，我们将图像分类实验的拟合与输入谱作比较。

### 降低 learning rate 与增大 batch size 的对比
{: #two-implementations-of-the-same-ratio-path}

先保持比值路径相同，但用不同方式实现它：一次运行固定 batch size、降低 learning rate，另一次运行固定 learning rate、增大 batch size。将两者的时钟和比值路径匹配起来。

我们用普通 SGD，在 6.5B 个 OpenWebText token 上训练了一个 300M 的 LLM，进行了这一比较。所有运行共享前 80% 的 token 预算，然后从同一个 checkpoint 分支，使用剩下的 20%。在固定 batch size 的运行中，WSD 在最后这段训练中逐渐降低 learning rate，而 8-1-1 则分为两个 learning rate 更低的阶段，每个阶段占 10%。如果 intrinsic time 和比值路径捕捉到了 schedule 的主要影响，那么每组 learning rate／batch size 配对的运行都应沿着近乎相同的 loss 曲线前进。

开头的互动图展示了这一结果：以 optimizer step 为横轴时，WSD 和 8-1-1 各自的两种实现相互分离；换成 intrinsic time 后，每组配对曲线便近乎重合。两种实现处理相同数据所需的更新次数不同，因此直接比较 step 会错开它们的训练进程。

蓝色与橙色并没有合成同一条曲线，因为 WSD 与 8-1-1 采用了不同的 \\(r(T)\\) 路径。这个比较说明，在这些运行中，同一条路径可以通过改变 learning rate 或 batch size 来实现，并产生非常相近的 loss 响应。

### 拟合 8-1-1，预测 WSD
{: #fit-one-schedule-and-predict-another}

相同路径的不同实现可以对齐，接下来要解释的是不同路径之间的差异：从 8-1-1 的两次 learning-rate 降档中拟合出的响应，能否预测 WSD 逐渐衰减 learning rate 时的 loss？

对于 LLM 的 validation loss，我们通过拟合确定各分量函数，而不直接使用 random feature model 中的精确量。我们的起点是 [Li et al. (2025)](https://arxiv.org/html/2509.19189v4#A2.SS2) 的七参数实用 FSL：他们已在 8-1-1 上拟合，并用拟合结果预测未参与拟合的 WSD 和 cosine 曲线。我们沿用这一先拟合、再跨 schedule 预测的流程，并改编其参数化方式：他们的固定 batch size surrogate 描述 learning rate 降档带来的响应，而我们直接用 batch size 与 learning rate 比值的倒数为噪声注入加权。这样得到的 forcing–memory surrogate 也能用于固定 learning rate、改变 batch size 的情形：

$$
\widehat L(T)
=L_\infty+A_{\mathcal F}(1+T)^{-q_{\mathcal F}}
+\int_0^T
\frac{A_0+A_1(1+u)^{-q_{\mathcal F}}}{r(u)}
\bigl(1+c_{\mathcal K}(T-u)\bigr)^{-q_{\mathcal K}}
\,\mathrm du.
$$

这个公式沿用前文的结构，将 baseline 与历次噪声注入留下的影响相加：

- \\(L_\infty+A_{\mathcal F}(1+T)^{-q_{\mathcal F}}\\) 描述 baseline 如何下降并接近 floor。
- \\(A_0+A_1(1+u)^{-q_{\mathcal F}}\\) 将噪声源分成不随时间下降的一部分，以及随训练逐渐减弱的一部分。除以 \\(r(u)\\)，就得到 schedule 调节后的注入强度。
- \\(\bigl(1+c_{\mathcal K}(T-u)\bigr)^{-q_{\mathcal K}}\\) 描述时刻 \\(u\\) 的注入到 \\(T\\) 时还留下多少影响。其中 \\(c_{\mathcal K}\\) 设置消退的时间尺度，\\(q_{\mathcal K}\\) 控制长时间后的衰减速度。

这些分量由 loss 曲线拟合得到；baseline 并不是单独测出的无噪声轨迹，噪声源幅度 \\(A_0,A_1\\) 也不由 \\(L_\infty,A_{\mathcal F}\\) 固定。

<figure class="surrogate-parameters research-interactive-figure" id="surrogate-parameter-explorer" data-surrogate-parameters data-lang="zh" data-src="./assets/data/surrogate-parameters.json?v=h3-a0-zero">
  <div class="surrogate-parameters__mount"></div>
  <figcaption><strong>参数与 LR schedule 如何改变 surrogate。</strong>初值来自多 checkpoint SGD 实验中，124M OpenWebText 模型的 6.5B-token 8-1-1 轨迹拟合，其中 A<sub>0</sub> 固定为零。与七参数自由拟合相比，拟合误差几乎不变：不加恒定源项，也能很好地拟合这条轨迹。图中曲线是这些参数在理想 schedule 下的计算结果，可切换总 loss、forcing（含 floor）和累积 memory；下图显示同一步数下的 LR。固定 batch size 为 16，基准 LR 初始为 0.1。图从第 1,000 步开始，但保留从第 0 步起的 memory。单条 schedule 视图中的点线显示与当前曲线有差异的初始拟合；滑条短线标出初值。</figcaption>
</figure>

开头互动图中的全部七个参数，包括 \\(q_{\mathcal K}\\)，都由固定 batch size 的 8-1-1 运行所测得的 validation loss 拟合。随后固定所有参数，仅将比值路径替换为 WSD 的路径。拟合过程中没有使用 WSD 分叉后的 loss。

Surrogate 拟合了 8-1-1 的两次阶梯式下降。换入 WSD 的比值路径后，它预测出逐渐加快的下降，并跟随了实测 loss。两次运行共享同一段训练前缀，因此真正检验跨 schedule 预测的是分叉后的 WSD 尾段。

一个学习曲线模型，应当通过预测训练发生变化后的结果来赢得我们的信任。
{: .research-takeaway #prediction-takeaway}

<details markdown="1">
<summary><strong>实验设置与 surrogate 拟合细节</strong></summary>

**训练与匹配。**初步的 30M 实验从一个已充分训练的普通 SGD checkpoint 出发，沿十一条比值路径继续训练，全部在相同的 intrinsic time 结束。在 300M 比较中，每组 learning rate／batch size 配对的运行都以若干次更新为一组，匹配数据量、intrinsic time 增量和 \\(B/\eta\\)。

**Surrogate 参数。**七个参数分别是 loss floor \\(L_\infty\\)、forcing 项幅度 \\(A_{\mathcal F}\\)、噪声源幅度 \\(A_0,A_1\\)、memory 项的时间尺度参数 \\(c_{\mathcal K}\\)，以及指数 \\(q_{\mathcal F},q_{\mathcal K}\\)。这一近似将有效响应分离为 \\(K(n,s)\approx J(T_s)k(T_n-T_s)\\)，其中 \\(J\\) 是噪声源幅度，\\(k\\) 是传播 kernel。

**固定指数的补充检验。**在 300M 实验中，我们也将 \\(q_{\mathcal K}=1\\) 固定，依据是下一节报告的跨数据集、模型大小的自由拟合结果都接近 1。其余六个参数只用原始、未平滑的 8-1-1 测量值拟合，RMSE 为 \\(1.31\times10^{-3}\\) nats/token。随后冻结所有参数，仅将比值路径替换为 WSD 的路径，在未参与拟合的分叉后尾段上，预测 RMSE 为 \\(1.58\times10^{-3}\\) nats/token。这两项误差属于固定指数的检验；开头互动图使用的是自由拟合结果。

**Hybrid Muon。**一次简短的校准为这些运行选出了不同的时钟和比值：\\(\widetilde T=\sum_t\eta_t^2\\) 和 \\(\widetilde r=B/\eta^2\\)。这些经校准的量同样使其配对曲线靠拢。

</details>

### 拟合出的 memory exponent 接近 1
{: #why-does-the-memory-exponent-keep-landing-near-one}

只使用 8-1-1 曲线、让全部七个参数自由参与拟合时，原先在不同数据集和模型大小下得到的 memory exponent 都接近 1：

| 数据集与设置 | \\(q_{\mathcal K}\\) | \\(q_{\mathcal F}\\) |
|---|---:|---:|
| OpenWebText, 124M, 2.5B tokens | 1.017 | 0.374 |
| FineWeb sample-10BT subset, 124M, 2.5B tokens | 0.952 | 0.405 |
| peS2o V2 s2orc full text, 124M, 2.5B tokens | 0.995 | 0.365 |
| OpenWebText, 300M, 6.5B tokens | 0.989 | 0.291 |

接下来，对三个 124M 数据集进行固定指数扫描：在每个 \\(q_{\mathcal K}\\) 下，用 8-1-1 重新拟合其余六个参数，观察 8-1-1 尾部误差如何随指定的指数变化。

<figure class="qk-profile research-interactive-figure" id="qk-profile-explorer" data-qk-profile data-lang="zh" data-src="./assets/data/qk-profiles-124m.json?v=near-one-005">
  <div class="qk-profile__mount"></div>
  <figcaption><strong>8-1-1 拟合对 memory exponent 的敏感性。</strong>每条橙色曲线显示 8-1-1 尾部（包含 checkpoint）log validation CE 残差的平均 Huber loss，并除以自身在所测试指数中的最小值。</figcaption>
</figure>

OpenWebText、FineWeb 和 peS2o 的 8-1-1 尾部误差分别在 \\(q_{\mathcal K}=1.020,\,0.935,\,0.985\\) 时最低，三个最优点都接近 1。

<details markdown="1">
<summary><strong>拟合目标、尾部误差与扫描最优点</strong></summary>

扫描将 \\(q_{\mathcal K}\\) 在 0.4 到 1.6 之间取值，其中 0.85 到 1.15 的间隔为 0.005，其余区间为 0.025。对每个值，我们在原来的 8-1-1 拟合窗口内，最小化 log validation CE 残差的 Huber loss，Huber 阈值为 \\(10^{-3}\\)，每个记录的 evaluation 等权。

图中评估的是 8-1-1 在 checkpoint 之后的尾部，包含 checkpoint 本身。由于这只是拟合窗口的一部分，橙色曲线的最低点可以与完整拟合目标的最低点不同。按 OpenWebText、FineWeb、peS2o 的顺序，完整窗口的网格最优点分别为 \\(1.015,\,0.950,\,0.995\\)，橙色尾部误差的最优点则为 \\(1.020,\,0.935,\,0.985\\)。

每条误差曲线都除以自身在所测试网格上的最小值，因此图中比较的是误差对指数的敏感性，而不是不同数据集之间的绝对误差。

前一张表保留的是原先七个参数的自由拟合结果。其中，原来的三个 124M 拟合在经 Huber 优化的多个初值结果中，选择 log 残差平方和最小的一组；新的固定指数扫描则按 Huber loss 选择，因此将网格最优点单独列出。这些是有限训练窗口内的 surrogate 比较，并不是对物理 kernel 指数的独立测量。

</details>

当 \\(q_{\mathcal K}=1\\) 时，surrogate 中的 kernel 在足够长的时间间隔下按 \\(1/(T-u)\\) 消退。这正好对应前文累积响应从有限值转向持续增长的边界；在边界上，等强度注入的累积响应按对数增长。因此，这些拟合得到的响应指数都接近理论中的 LM/IM 边界。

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

一个可能的解释是，不同文本语料共享某些统计结构，使模型中的噪声响应具有相近的衰减规律。另一种可能是，表示学习与优化过程会逐渐塑造相似的有效谱结构，使 memory exponent 靠近 1。我们将在未来的工作中检验这些猜测，研究数据与训练动力学如何共同影响 LLM 中的 \\(q_{\mathcal K}\\)，以及为什么它在这些实验中接近 1。

### 图像分类：loss 拟合与像素谱
{: #image-classification-and-pixel-spectrum}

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

## 延伸阅读
{: #further-reading}

- **经验 scaling law：**[Kaplan et al. (2020)](https://arxiv.org/abs/2001.08361), Scaling Laws for Neural Language Models。语言模型 loss 如何依赖模型大小、数据量和计算量。
- **谱模型：**[Paquette et al. (2024)](https://proceedings.neurips.cc/paper_files/paper/2024/hash/1dccfc3ee01871d05e33457c61037d59-Abstract-Conference.html), 4+3 Phases of Compute-Optimal Neural Scaling Laws。一个可求解模型，将数据与目标的结构联系到计算最优的不同区域。
- **Learning rate 与 batch size：**[Smith et al. (2018)](https://arxiv.org/abs/1711.00489), Don't Decay the Learning Rate, Increase the Batch Size。用增大 batch size 替代 learning rate 衰减的实验。
- **预测完整轨迹：**[Li et al. (2025)](https://arxiv.org/abs/2509.19189), Functional Scaling Laws in Kernel Regression: Loss Dynamics and Learning Rate Schedules。Intrinsic time 理论，以及对 LLM 学习曲线的 surrogate 预测。
- **最优 schedule：**[Bordelon and Mori (2026)](https://arxiv.org/abs/2602.04774), Theory of Optimal Learning Rate Schedules and Scaling Laws for a Random Feature Model。最优退火如何依赖谱与任务。

---

*本文基于 From Spectra to Joint Schedules in LLM Pre-training: 3+3(+2) Scaling-Law Regimes（[Wang et al. (2026)](https://arxiv.org/abs/2609.40148)），由 Yichen Wang、Fanghui Liu 和 Yudong Chen 合作完成。*
