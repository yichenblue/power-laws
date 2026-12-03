---
layout: single
title: "简化模型能告诉我们哪些大模型训练规律？"
date: 2026-09-28
permalink: /posts/power-laws/zh/
redirect_from:
  - /posts/when-do-learning-curves-follow-power-laws/zh/
lang: zh-CN
locale: zh-CN
date_format: "%Y年%m月%d日"
excerpt: "同一次 300M 语言模型拟合预测了另一种学习率方案下的 loss，也在随机特征模型的相图上标出了这次训练的位置。两个响应指数怎样把简化模型和大模型联系起来？"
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
    - title: "这次语言模型训练落在相图的哪里？"
      id: where-do-llms-land
    - title: "在简化模型里，究竟能算出什么？"
      id: why-sgd-has-memory
    - title: "相图的两根轴从哪里来？"
      id: where-power-law-decay-comes-from
    - title: "给定响应，改变训练方案会怎样？"
      id: how-data-and-schedules-change-loss
      subsections:
        - title: "退火可以减少新噪声，但不能立即清除旧噪声"
          id: how-training-schedules-transform-the-response
    - title: "回到大模型，检验对训练干预的预测"
      id: from-theory-to-llm-pretraining
      subsections:
        - title: "同一条路径，换一种实现"
          id: two-implementations-of-the-same-ratio-path
        - title: "改变路径，参数不动还能预测吗？"
          id: fit-one-schedule-and-predict-another
        - title: "在不同 checkpoint 降低学习率"
          id: why-loss-drops-when-learning-rate-falls
    - title: "LLM 在相图上的位置能定得多准？"
      id: why-does-the-memory-exponent-keep-landing-near-one
    - title: "从预测一条轨迹，到理解它的位置"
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

只看一个语言模型在一种学习率方案下的训练记录，能预测它换一种方案后的 loss 吗？我们从一个只训练输出权重的随机特征模型出发，用它描述误差如何消退。在一个 300M 语言模型上，只用 8-1-1 轨迹拟合参数，就预测到了同一 checkpoint 出发、改用 warmup–stable–decay（WSD）后的验证 loss。
{: .research-lead #introduction}

在下面的动画中选择「WSD 预测」。深橙色实线是用来拟合的 8-1-1 训练记录。固定全部七个参数，只把输入换成 WSD 的训练方案，就得到蓝色长虚线。蓝色实线是实际跑完 WSD 后测得的结果，可以直接检验预测。

<figure id="training-clock-animation" class="research-interactive-figure">
  <div data-training-clock data-clock-src="./assets/data/training-clock.json" data-lang="zh">
    <img class="training-clock__fallback" src="./assets/images/training-clock-static.svg" alt="Intrinsic time 下的 WSD 与 8-1-1 配对曲线；选择阶段可以对比时钟、拟合和冻结参数后的预测。" width="800" height="460" loading="eager" fetchpriority="high" decoding="async">
  </div>
  <figcaption id="training-clock-setup"><strong>从 8-1-1 预测 WSD。</strong>300M nanoGPT 在 OpenWebText 上用普通 SGD 训练。灰线是固定学习率和 batch size 的共享前缀。分叉后，8-1-1 分两次降学习率（橙色），WSD 逐渐降学习率（蓝色）。每种颜色的深线固定 batch、调学习率，浅线固定学习率、调 batch，两种实现匹配整条 \(B/\eta\) 路径。沿用 <a href="https://arxiv.org/html/2509.19189v4#S6.SS2">Li et al. (2025)</a> 的拟合与迁移方法，我们用论文中重新参数化的 functional scaling law（FSL）拟合深橙色轨迹。WSD 的 loss 仅用于检验预测。</figcaption>
</figure>

## 这次语言模型训练落在相图的哪里？
{: #where-do-llms-land}

刚才预测 WSD 的那次拟合，还给出了两个数：\\(q_{\mathcal F}=0.291\\) 和 \\(q_{\mathcal K}=0.989\\)。在随机特征模型中，前者描述可学习的初始误差怎样消退，后者描述一次随机更新对未来误差的影响怎样消退。论文按这两种响应的行为划分了 \\(3+3(+2)\\) 个传播区域。既然从 LLM 的训练记录也能估计这两个指数，我们就能在同一张图上标出这次训练的位置。

在下面的相图中，先找到刚才预测 WSD 的 300M 点。它落在 \\(q_{\mathcal K}=1\\) 线的下方，紧贴长期记忆区 LM₁ 与可积记忆区 IM₁ 的交界。这个位置有动力学含义。若一次扰动的长时影响按 \\(v^{-q_{\mathcal K}}\\) 消退，持续等强度注入时，过去扰动留下的总权重在边界下方会一直增长，在上方则趋于有限值。

<figure class="phase-explorer research-interactive-figure" id="phase-explorer" data-phase-explorer data-map-source="./assets/images/phase-map-paper.svg" data-source="./assets/data/phase-explorer.json?v=20261203-fit-overview" data-lang="zh">
  <div class="phase-explorer__fallback">
    <img src="./assets/images/phase-explorer-static.svg?v=20261203-fit-overview" width="780" height="376" alt="完整传播相图和语言模型的拟合点；纵轴从 0 到 2，横线标出 qK=1。" loading="lazy">
  </div>
  <div class="phase-explorer__interactive" hidden></div>
  <figcaption><strong>不同训练设置下的响应指数。</strong>圆环标出<a href="#training-clock-animation">图</a>用来预测 WSD 的 300M 拟合。先看全部点与横线之间的距离，再放大到 1 附近。选择一个点可以查看它的两个指数、训练时钟和拟合设置。</figcaption>
</figure>

默认图汇集了自然文本训练的 24 个主要拟合。横线是理论给出的 \\(q_{\mathcal K}=1\\) 边界。把纵轴拉到 0–2，可以同时看见聚集与偏离：24 个点的中位数为 0.956，其中 20 个落在 0.8–1.2。低处的两个点分别来自 Hybrid Muon 和全程 cosine，高处的两个点来自更大 batch 的 SGD。各点使用各自的训练窗口和时钟，多 checkpoint 与不同 schedule 的拟合有些共用训练前缀，因此这个计数描述的是图中的分布。

| 拟合设置 | \\(q_{\mathcal K}\\) |
|---|---|
| 四组基准 SGD（124M / 300M） | 0.952–1.017 |
| 8-1-1，峰值 LR 提到 0.1（124M / 300M） | 0.948、0.960 |
| 124M SGD，四个分叉点由早到晚 | 0.942、0.852、1.018、0.953 |
| 124M Adam，同样四个分叉点 | 0.999、0.939、0.959、1.063 |
| 124M SGD，直接拟合五条 WSD（峰值 LR 0.0025–0.1） | 0.869–0.972 |
| 300M SGD，更大 batch 的三个 8-1-1 拟合 | 1.116–1.232 |
| 300M Hybrid Muon，8-1-1 | 0.794 |
| 300M SGD，从初始化起采用 cosine | 0.452 |

两组峰值 LR 为 0.1 的结果来自论文的跨 schedule 检验。多 checkpoint 实验则在 0.65B、1.30B、2.60B 和 5.20B tokens 处分叉，分别用每条 8-1-1 轨迹自由拟合七参。这组 SGD 和 Adam 使用的拟合时钟都是 \\(T=\sum_t\eta_t\\)；Hybrid Muon 使用归一化的平方时钟 \\(T=\sum_t(\eta_t/\eta_{\rm base})^2\\)。时钟决定扰动的“年龄”怎样计算，因此比较优化器时也要看点旁的拟合设置。

<details markdown="1">
<summary>图 1 的 300M 点与三个基准 124M 点的完整坐标</summary>

| 训练数据与模型 | tokens | \\(q_{\mathcal F}\\) | \\(q_{\mathcal K}\\) |
|---|---:|---:|---:|
| OpenWebText，300M（[图](#training-clock-animation)） | 6.5B | 0.291 | 0.989 |
| OpenWebText，124M | 2.5B | 0.374 | 1.017 |
| FineWeb，124M | 2.5B | 0.405 | 0.952 |
| peS2o V2，124M | 2.5B | 0.365 | 0.995 |

</details>

要理解为什么可以这样对齐，先倒回到能够精确计算这两个响应的模型。

## 在简化模型里，究竟能算出什么？
{: #why-sgd-has-memory}

我们从固定表示的线性随机特征模型出发：输入经过一个固定随机映射，只有输出权重参与训练。对于 Gaussian 输入、平方损失和在线 SGD，在给定随机表示后，期望平方预测误差 \\(R_t\\) 满足精确递推

$$
R_t=F_t+\sum_{s<t}K_{t,s}\bigl(R_s+\sigma^2\bigr).
$$

\\(F_t\\) 是 forcing：初始目标误差在没有反馈时如何传播。\\(K_{t,s}\\) 是 memory kernel：第 \\(s\\) 步注入的误差如何影响第 \\(t\\) 步。噪声源包含剩余预测误差 \\(R_s\\)，也包含标签噪声方差 \\(\sigma^2\\)。所以即使标签完全干净，minibatch 采样仍然可能产生 memory。

设学习率为 \\(\eta_t\\)，batch size 为 \\(B_t\\)，minibatch 梯度误差为 \\(\xi_t\\)。普通 SGD 可以写成

$$
\theta_{t+1}=\theta_t-\eta_t\nabla\mathcal L(\theta_t)-\eta_t\xi_t.
$$

给定当前参数并独立采样时，\\(\xi_t\\) 的条件均值为零，协方差为 \\(\Sigma(\theta_t)/B_t\\)，其中 \\(\Sigma\\) 是单样本梯度的协方差。因此，每一步参数扰动的方差尺度是 \\(\eta_t^2/B_t\\)。

但扰动有多大，只是问题的一半。下一步更新从已经被扰动的参数出发，再下一步也是如此。过去的扰动可能很快被消除，也可能持续影响很久。我们把这种历史影响称为 memory；在这里，它指一次随机扰动对后来 loss 的影响能持续多久。

递推揭示了两种可以分别考察的时间响应：即使两次训练今天的误差一样，尚未学会的信号和过去采样留下的误差也可以占不同比重。给定随机表示时，我们可以算出它们各自怎样传播。在 LLM 上，能够观测的是总的验证 loss；能否从中估计这些响应，还需要用另一次训练干预来检验。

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

忽略 \\(\mathcal E_n\\)，就得到上式的二阶响应近似。在固定更新步数下，若将采样噪声乘以 \\(\epsilon\\)，则在导数和三阶矩具有一致界的条件下，保留项的主导贡献是 \\(\epsilon\\) 的二次项，而余项为 \\(O(\epsilon^3)\\)。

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

## 相图的两根轴从哪里来？
{: #where-power-law-decay-comes-from}

先暂时忽略新注入的噪声。在[图](#fast-slow-landscape)的二次损失中，不同方向有不同曲率。较陡的方向梯度较大，同样的参数偏差通常消除得更快；较平的方向则需要更长时间。
{: #different-directions-learn-at-different-speeds}

<figure id="fast-slow-landscape" class="research-interactive-figure curvature-landscape" data-curvature-landscape data-lang="zh">
  <a class="curvature-landscape__fallback" href="./assets/images/fast-slow-landscape.png" aria-label="放大快方向与慢方向的 landscape 示意图">
    <img src="./assets/images/fast-slow-landscape.png" alt="左图为同一二次 loss landscape 的蓝色陡截面与橙色平缓截面；右图在相同坐标尺度下比较两个方向，从相同参数偏差出发、以相同 learning rate 进行四次全梯度更新。蓝色方向的误差缩小较多，橙色方向缩小较少。" width="2271" height="1091" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;">
  </a>
  <div class="curvature-landscape__interactive" hidden></div>
  <figcaption><strong>相同步长下，较陡的方向每次消除更大比例的误差。</strong><span class="curvature-landscape__interactive-note">粗彩线表示已走过的轨迹，空心圆表示起点。</span></figcaption>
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

[图](#spectral-response-explorer)把各特征方向的贡献相加，得到随时间衰减的响应。[图](#rapid-target-explorer)检验论文对响应衰减的预测。左侧和中间的面板分别考察 forcing 和单次注入的 memory。两个面板中的浅色阶梯线累加特征值 \\(\lambda_j\le 1/T\\) 的慢方向上的权重。如果这一累计谱权重在理论适用的尺度范围内按 \\(T^{-q}\\) 衰减，对应的深色响应曲线也应具有相同的幂律指数 \\(q\\)。
{: #from-one-update-to-loss}

<figure id="rapid-target-explorer" class="rapid-target research-interactive-figure" data-rapid-target data-src="./assets/data/rapid-target-response.json?v=20261202-single-updates" data-lang="zh">
  <div class="rapid-target__fallback">
    <img src="./assets/images/main-fig2-forcing.png" alt="按目标加权的 forcing 项以快于任意负幂的速度衰减。">
    <img src="./assets/images/main-fig2-memory.png" alt="单次噪声注入的 memory 项呈现四分之三次幂的幂律尾部。">
    <img src="./assets/images/main-fig2-loss.png" alt="小 batch size 下的 SGD 风险逐渐进入由 memory 项控制的幂律尾部。">
  </div>
  <div class="rapid-target__interactive" hidden></div>
  <figcaption><strong>累计谱权重与响应的衰减。</strong> 本例取 \(\lambda_j=j^{-0.8}\)、\(\lvert\theta_j^\star\rvert^2\propto e^{-j}\)。左图中，慢方向上的目标能量很小，橙色的累计权重和 forcing 都比任意负幂衰减得快。中图按 \(\lambda_j^2\) 加权，蓝色阶梯线与单次响应 \(k(T)\) 在图示幂律区间近似平行，斜率约为 \(-3/4\)。右图显示累积 memory 主导后期的 loss。空心点是 20 次 SGD 运行的均值。</figcaption>
</figure>

这组例子说明了一个容易被忽略的问题：观测到 loss 呈幂律，并不足以反推出它的来源。未学会的信号可以形成幂律，训练噪声的历史影响也可以形成幂律。不同机制可能给出相近的斜率，这就是仅凭总 loss 指数无法识别机制的原因。
{: #loss-slope-takeaway}

固定学习率和 batch size 时，同一幂律窗口内的 loss 斜率可以用来外推这条曲线。要预测换方案后的 loss，还得知道斜率来自哪个分量：在内在时间上，若 forcing 仍主导，指数可以保持；若累积 memory 主导，改变噪声注入路径就可能改变指数。这正是开篇用两个响应坐标给语言模型定位的理由。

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

[图](#spectral-examples-explorer)中的六种构造对比幂律、对数修正、周期起伏和指数衰减，展示改变谱与目标会如何影响学习曲线。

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

在论文的幂律随机特征模型（PLRF）中，这个谱判据可以算得更具体。取 \\(\lambda_j=j^{-2\alpha}\\)、\\(\theta_j^\star=j^{-\beta}\\)，且 \\(2\alpha+2\beta>1\\)。当 \\(\alpha>1/4\\) 时，在相应标度窗口中，慢方向的目标权重与平方谱权重分别给出

$$
q_{\mathcal F}=\frac{2\alpha+2\beta-1}{2\alpha},\qquad
q_{\mathcal K}=2-\frac{1}{2\alpha}.
$$

\\(\alpha,\beta\\) 描述**不同特征方向之间**的差异：特征值和目标系数怎样随方向编号衰减。\\(q_{\mathcal F},q_{\mathcal K}\\) 描述**训练过程中**的变化：初始误差消退多快，一次噪声注入的影响能持续多久。比较不同训练方案时，直接用到的正是这两种时间响应。即使底层谱和目标系数没有规则的幂律，只要响应有幂律尾部，这两个指数仍然有意义。
{: #why-response-exponents}

回看[图](#phase-explorer)。\\(q_{\mathcal K}=1\\) 决定单次扰动响应是否可积；\\(q_{\mathcal F}=1\\) 对初始误差响应提出同一个问题；\\(q_{\mathcal F}=q_{\mathcal K}\\) 则标出二者衰减一样快的位置。这三条线划出三个长期记忆区和三个可积记忆区。当 \\(0<\alpha<1/4\\) 时，平方谱权重随宽度增长，还要单独区分两个有限宽度区（finite bulk，FB）。这两个区域保留了显式的宽度依赖。\\(3+3(+2)\\) 数的就是这些传播情形。
{: #three-kinds-of-memory}

## 给定响应，改变训练方案会怎样？
{: #how-data-and-schedules-change-loss}

相图给出一次误差能留下多久，要预测一整条轨迹，还需要知道每一步注入多少误差。普通 SGD 中，一步更新让内在时间前进 \\(\eta_t\\)，同时注入尺度为 \\(\eta_t^2/B_t\\) 的方差。两者相除，就得到每单位内在时间的注入尺度：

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

### 退火可以减少新噪声，但不能立即清除旧噪声
{: #how-training-schedules-transform-the-response}

若后期让 \\(r(T)\\) 增长得更快，新噪声会减少。但早期已经注入的误差仍需按 \\(k(T)\\) 消退。在论文的幂律窗口及相应条件下，相对于同 schedule 的 clean-label SGD，标签噪声额外响应的衰减指数受 \\(q_{\mathcal K}\\) 限制。这就是 memory ceiling。

因此，schedule 可能保持 clean-label SGD 的下降指数，也可能让更慢的噪声响应主导，改变指数；如果额外响应不再以正幂次衰减，原来的下降幂律就被破坏。这里 clean-label SGD 仍有 minibatch noise，它的指数一般不等于 forcing 指数。

[图](#schedule-explorer)比较了 clean-label SGD 的 excess-loss 指数 \\(q_0\\)（描述 loss 高于其 floor 的部分按 \\(T^{-q_0}\\) 衰减）与比值增长指数 \\(\vartheta\\)（由 \\(r(T)\sim T^\vartheta\\) 定义）。clean-label SGD 仍包含 minibatch noise，因此 \\(q_0\\) 一般不等于 forcing 指数 \\(q_{\mathcal F}\\)。

<figure class="schedule-explorer research-interactive-figure" id="schedule-explorer" data-schedule-explorer data-map-source="./assets/images/schedule-map-paper.svg" data-lang="zh">
  <div class="schedule-explorer__fallback"><img src="./assets/images/main-fig4-schedule-map.png" alt="相图展示了 schedule 何时保持、改变或破坏 clean-label SGD 的幂律。" style="display:block;width:min(100%,570px);height:auto;margin-inline:auto;"></div>
  <div class="schedule-explorer__interactive" hidden></div>
  <figcaption><strong>保持、改变或破坏。</strong> 点击区域或边界选择示例，也可拖动滑条调整参数。右侧曲线为渐近示意。</figcaption>
</figure>

<details markdown="1">
<summary>三条误差曲线的定义与尾部示例</summary>

三条曲线分别是 clean excess loss \\(E_0=R_0-R_{\mathrm{app}}\\)、加入 label noise 后的额外误差 \\(\Delta R=R_\sigma-R_0\\)，以及两者之和 \\(E_\sigma=E_0+\Delta R\\)。clean-label SGD 本身包含采样效应，因此 \\(E_0\\) 不是 forcing 项，\\(\Delta R\\) 也不是全部 memory。

[图](#schedule-explorer)的右侧面板采用归一化的尾部示例，取 \\(T\geq1\\)，并固定 \\(a=0.35\\)：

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

在语言模型上可以直接改变比值路径，检验这个理论预期的方向。论文把一个 30M OpenWebText 模型从同一 checkpoint 分出 11 条普通 SGD 轨迹，固定 batch size 为 8，改变 \\(B/\eta\\) 的增长指数 \\(\vartheta\\)。在相同的内在时间终点，\\(\vartheta\\) 越大，验证 loss 越低，继续增大 \\(\vartheta\\) 的收益逐渐减小。各分支消耗的 token 数不同，测到的是单个 seed 的总验证交叉熵。这组实验支持比值路径会改变 loss 的预测；定理中的 noisy–clean gap 与渐近指数仍需另行测量。

## 回到大模型，检验对训练干预的预测
{: #from-theory-to-llm-pretraining}

现在回到[图](#training-clock-animation)。动画把两次检验放在了一起：我们先固定理论中的比值路径，改变它的实现方式；再改变路径本身，看已拟合的响应能否预测另一条轨迹。

### 同一条路径，换一种实现
{: #two-implementations-of-the-same-ratio-path}

我们在 6.5B 个 OpenWebText token 上用普通 SGD 训练 300M nanoGPT。各运行共享前 80% 的 token 预算所对应的训练，再从相同 checkpoint 分支。一种实现固定 batch size、改变学习率；另一种固定学习率、改变 batch size。通过成组更新，匹配每组处理的数据量、内在时间增量和 \\(B/\eta\\)。

WSD 与 8-1-1 提供两条不同路径：前者在尾段逐渐降低学习率，后者分成两个较低学习率的阶段。对每条路径，我们各比较上述两种实现。

[图](#training-clock-animation)可以在更新步数和内在时间两种横轴之间切换。以更新步数为横轴时，配对曲线相互分离；换成内在时间后，同一条比值路径的两种实现近乎重合。但 WSD 与 8-1-1 之间仍然存在差异。也就是说，在这些运行中，改变路径会改变 loss，而只改变路径的学习率与 batch-size 实现方式，影响小得多。

### 改变路径，参数不动还能预测吗？
{: #fit-one-schedule-and-predict-another}

第二项检验更进一步。我们沿用 [Li 等人](https://arxiv.org/abs/2509.19189)的“拟合一种 schedule，再预测另一种”流程，但将噪声注入直接写成联合比值 \\(r(T)\\) 的函数，使模型也能描述固定学习率、改变 batch size 的训练。

预测 loss 由三项组成，分别是 loss floor、随内在时间衰减的 baseline，以及历次噪声注入在时刻 \\(T\\) 留下的影响。

$$
\widehat L(T) = L_\infty + A_{\mathcal F}(1+T)^{-q_{\mathcal F}} + \int_0^T \frac{A_0+A_1(1+u)^{-q_{\mathcal F}}}{r(u)\bigl(1+c_{\mathcal K}(T-u)\bigr)^{q_{\mathcal K}}}\,\mathrm du.
$$

积分分子中的 \\(A_0\\) 是噪声源的恒定部分，\\(A_1(1+u)^{-q_{\mathcal F}}\\) 是随训练减弱的部分。时刻 \\(u\\) 的注入强度还取决于当时的比值 \\(r(u)\\)，这次注入对当前 loss 的影响随经过的内在时间 \\(T-u\\) 衰减。幂律项中的偏移量 1 使各项在时间原点取有限值。模型的七个参数都由有限训练窗口内的 loss 拟合得到，baseline 也由这次拟合推断。噪声源和 baseline 的幅度可以不同。

[图](#training-clock-animation) 用的是七个参数全部放开、只拟合固定 batch 的 8-1-1 实测 loss 的版本。固定这七个数，换入 WSD 的路径后，预测曲线跟随实测曲线的下弯。[图](#phase-explorer) 中的 300M 点也取自这同一次拟合。论文另行做过固定 \\(q_{\mathcal K}=1\\)、只拟合其余六个参数的对照。这里的 \\(0.989\\) 是让数据自由选择指数得到的。
{: #prediction-takeaway}

### 在不同 checkpoint 降低学习率
{: #why-loss-drops-when-learning-rate-falls}

前面的检验固定了分叉点。现在换一个实验问题：如果同一种学习率干预发生在训练的不同阶段，loss 会怎样变化？我们在 OpenWebText 上分别用普通 SGD 和 Adam 训练 124M nanoGPT，从四个 checkpoint 分别启动 8-1-1，将分支与对应的恒定 LR 主线对照。

<figure class="checkpoint-decay research-interactive-figure" id="checkpoint-decay" data-checkpoint-decay data-source="./assets/data/checkpoint-decay.json?v=20261126" data-adam-source="./assets/data/checkpoint-decay-adam.json?v=20261201" data-lang="zh">
  <div class="checkpoint-decay__fallback"><img src="./assets/images/checkpoint-decay-static.svg" width="780" height="480" alt="SGD 在 OpenWebText 上训练 124M nanoGPT 时，四条 8-1-1 分支的 validation loss 和学习率。"></div>
  <div class="checkpoint-decay__interactive" hidden></div>
  <figcaption><strong>不同训练阶段，learning-rate decay 都会改变 loss 曲线。</strong> 我们分别用 SGD 和 Adam 在 OpenWebText 上训练 124M nanoGPT。两种优化器在相同的四个 token 位置从各自的恒定 LR 主线分叉。选择 checkpoint，可以比较学习率下降后两组实验的 loss。</figcaption>
</figure>

<details markdown="1">
<summary>实验设置</summary>

两组实验使用相同的初始化、训练 tokens、大小为 16 的 batch 和含 1,024 个 contexts 的验证集。SGD 和 Adam 的峰值学习率分别为 0.1 和 0.0003。四条分支分别从 0.65B、1.30B、2.60B 和 5.20B tokens 开始。8-1-1 将完整训练时长按 80%、10%、10% 分为三段，各段目标学习率为峰值的 1、1/√10 和 1/10。[图](#checkpoint-decay)的下方面板显示实际执行的分段平均学习率。同时选择两种优化器时，纵轴显示该段学习率与各自峰值之比。

总览从 0.4B tokens 开始。实心点标出分支的实测 loss，空心点标在恒定 LR 主线上距游标最近的实际评估位置。两条恒定 LR 主线均在 5.20B tokens 处结束。分叉后降幅等于分叉点的 loss 减去分支当前的 loss。[SGD 数据与 token 网格](./assets/data/checkpoint-decay.json) · [相同网格上的 Adam 数据](./assets/data/checkpoint-decay-adam.json)。

</details>

这些是干预后实测的轨迹。再选其中最长的 Adam 分支拟合响应模型，就能单独查看总 loss 里各分量对参数的敏感性。下图把同一组参数用于不同的理想学习率方案，展示模型算出的轨迹。

<figure class="surrogate-parameters research-interactive-figure" id="surrogate-parameter-explorer" data-surrogate-parameters data-lang="zh" data-src="./assets/data/surrogate-parameters.json?v=adam-h3-20k">
  <div class="surrogate-parameters__mount"></div>
  <figcaption><strong>学习率方案与预测 loss。</strong>默认参数取自<a href="#checkpoint-decay">图</a>中 124M OpenWebText 模型的 Adam 实验。8-1-1 轨迹在 5.20B tokens 处分叉，到 6.5B tokens 结束。拟合固定 \(A_0=0\)，得到 \(q_{\mathcal F}=0.370\)、\(q_{\mathcal K}=1.063\)。固定 batch size 为 16，初始峰值学习率为 \(3\times10^{-4}\)。上方面板用这组参数计算各理想学习率方案下的总 loss、forcing（含 floor）或累积 memory，下方面板给出对应的学习率。曲线从第 20,000 步开始显示，memory 从第 0 步起累积。在单个方案中调整参数时，点线标出初始拟合作为对照。</figcaption>
</figure>

## LLM 在相图上的位置能定得多准？
{: #why-does-the-memory-exponent-keep-landing-near-one}

图中的点是有限窗口内拟合得到的。以 300M 基准点为例，\\(q_{\mathcal K}=0.989\\) 离 1 只有 0.011。换一个很接近的指数，如果重新调整其余参数，曲线会差多少？我们先在三个基准 124M 数据集上逐个固定 \\(q_{\mathcal K}\\)，重新拟合其余六个参数，再比较 8-1-1 分叉后的误差。

<figure class="qk-profile research-interactive-figure" id="qk-profile-explorer" data-qk-profile data-lang="zh" data-src="./assets/data/qk-profiles-124m.json?v=near-one-005">
  <div class="qk-profile__mount"></div>
  <figcaption><strong>8-1-1 拟合对 memory exponent 的敏感性。</strong>每条橙色曲线显示 8-1-1 尾部（包含 checkpoint）log validation CE 残差的平均 Huber loss，并除以自身在所测试指数中的最小值。</figcaption>
</figure>

OpenWebText、FineWeb 和 peS2o 的 8-1-1 尾部误差分别在 \\(q_{\mathcal K}=1.020,\,0.935,\,0.985\\) 时最低，三个最优点都接近 1。

<details markdown="1">
<summary><strong>固定指数扫描的窗口、目标函数与归一化</strong></summary>

扫描将 \\(q_{\mathcal K}\\) 在 0.4 到 1.6 之间取值，其中 0.85 到 1.15 的间隔为 0.005，其余区间为 0.025。对每个值，我们在原来的 8-1-1 拟合窗口内，最小化 log validation CE 残差的 Huber loss，Huber 阈值为 \\(10^{-3}\\)，每个记录的 evaluation 等权。

[图](#qk-profile-explorer)评估的是 8-1-1 在 checkpoint 之后的尾部，包含 checkpoint 本身。由于这只是拟合窗口的一部分，橙色曲线的最低点可以与完整拟合目标的最低点不同。按 OpenWebText、FineWeb、peS2o 的顺序，完整窗口的网格最优点分别为 \\(1.015,\,0.950,\,0.995\\)，橙色尾部误差的最优点则为 \\(1.020,\,0.935,\,0.985\\)。

每条误差曲线都除以自身在所测试网格上的最小值，因此这些曲线比较的是误差对指数的敏感性，而不是不同数据集之间的绝对误差。

其中，原来的三个 124M 拟合在经 Huber 优化的多个初值结果中，选择 log 残差平方和最小的一组；新的固定指数扫描则按 Huber loss 选择，因此将网格最优点单独列出。这些是有限训练窗口内的 surrogate 比较，并不是对物理 kernel 指数的独立测量。

</details>

这很值得关注，因为 \\(q_{\mathcal K}=1\\) 恰好是长期记忆与可积记忆的边界。但目前只能说，有限训练窗口中的有效拟合坐标接近这个边界，不能据此认定 LLM 的真实渐近记忆指数就是 1，更不能直接反推出唯一的数据谱或目标结构。

另外两组实验能直接看出拟合精度的差别。在 300M 全程 cosine 轨迹上，自由拟合给出 \\(q_{\mathcal K}=0.452\\)，validation CE 的 RMSE 为 0.000646；固定指数为 1 后重拟合，RMSE 仅升至 0.000662。自由拟合中选出的候选解已达到函数评估次数上限。对这条轨迹而言，相隔很远的两个指数都能拟合出相近的 loss。

另一个例子来自最早的 Adam 分支。七参自由拟合给出 0.999。固定 \\(A_0=0\\)，依次把 \\(A_1\\) 的搜索上限设为 \\(10^5,10^6,10^7\\)，同一条训练记录给出的 \\(q_{\mathcal K}\\) 分别为 2.557、0.990、0.887。可以在[图](#phase-explorer)打开固定 \\(A_0=0\\) 的对照，查看全部 14 个同轨迹重拟合。打开“其他实验设置”还可比较 30M 语料干预和不同拟合窗口或幅度约束的结果。例如，在同一条较大 batch 的 300M WSD 轨迹上，调整噪声幅度上限就使点估计从 20.473 变为 0.300。完整视图会扩展坐标轴，保留这些点的实际位置。

改变优化器还会改变用于对齐的训练坐标。Hybrid Muon 实验经短程校准后，使用的是 \\(\sum_t\eta_t^2\\) 和 \\(B/\eta^2\\)，而不是普通 SGD 的 \\(\sum_t\eta_t\\) 和 \\(B/\eta\\)。这是经验发现，不是本文 SGD 理论已经推导出的普适坐标。

换一个任务也能检验这套方法有没有分辨力。沿用同一拟合流程，ImageNet-32 上的 ResNet-18 给出 \\((q_{\mathcal F},q_{\mathcal K})\approx(0.533,1.440)\\)，落在 \\(\mathrm{IM}_1\\) 内部，比这四组 LLM 训练离边界更远。下面分别给出语料统计和图像实验，考察哪些数据特征可能与拟合的位置有关。

<details markdown="1">
<summary>补充实验：三个训练语料中的 token 频率</summary>

[图](#corpus-zipf-explorer)比较这三个训练语料中的 token 频率。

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

我们将这个拟合出的 memory exponent 与同一数据集的原始像素协方差谱比较（见[图](#imagenet-evidence-explorer)）。对 16,000 张类别均衡的训练图像，特征值在秩 16–256 内近似满足 \\(\lambda_j\propto j^{-p}\\)，其中 \\(p\approx1.318\\)。在前面的谱模型中，kernel 按特征值平方加权，因此这一谱斜率对应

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

**训练与测量。**模型采用 CIFAR-style stem 和 GroupNorm 的 ResNet-18，从随机初始化开始，在 ImageNet-32 的 1,281,167 张、共 1,000 类图像上训练。Batch size 为 128；SGD 不使用 momentum 或 weight decay。训练共 50 epochs，前 40 epochs 的 learning rate 为 0.01，接下来五个为 \\(0.01/\sqrt{10}\\)，最后五个为 0.001。[图](#imagenet-evidence-explorer)中的每次测量均为同一组 5,000 张 validation 图像上的平均 cross-entropy，每类五张。WSD 共享前 40 epochs，并在最后十个 epochs 将 learning rate 从 0.01 线性降至 0.001。

**Loss 拟合。**这里使用论文采用的拟合版本。10,000 个已记录的 8-1-1 测量点中，拟合排除最早的 1,000 个点，在剩余共享前缀中按排名等距选出 3,193 个点，再保留全部 2,277 个分叉后点，共 5,470 个拟合观测。窗口从第 52,688 次更新开始，约为 epoch 5.264。不做平滑；目标为 log-CE 残差的 Huber loss，阈值为 \\(10^{-3}\\)，每个选中观测等权。Surrogate 保留从第零步开始的完整 learning-rate 与 batch-size 历史。完整训练视图包含拟合窗口之前的观测；默认视图与论文的第 35–50 epoch 展示区间一致。

拟合指数为 \\(q_{\mathcal F}=0.532638\\)、\\(q_{\mathcal K}=1.439739\\)。在选中的拟合点上，RMSE 为 0.02668 nats/image；在分叉后的 8-1-1 尾部为 0.006519。冻结所有参数后，WSD 分叉后预测的 RMSE 为 0.02033；这些 WSD 观测没有参与拟合。

**像素协方差。**我们选取 16,000 张类别均衡的训练图像，将原始 RGB 值除以 255，每张图像展平为 3,072 个坐标，各坐标中心化后按 \\(1/N\\) 计算协方差；计算该谱时不做数据增强。在预设的秩区间 16–256 内，对 log 特征值与 log 秩做普通最小二乘拟合，得到 \\(p=1.318016\\)、\\(R^2=0.99954\\)。另两个预设区间 8–128 和 32–512 分别给出 \\(p=1.285156\\) 与 \\(1.364180\\)。换算 \\(2-1/p\\) 使用谱模型中按特征值平方加权的 kernel。[绘图数据与来源哈希](./assets/data/imagenet-evidence.json)记录了论文采用的拟合版本、选中的拟合点与谱计算。

</details>

</details>

<details id="scaling-law-background" markdown="1">
<summary><strong>背景：跨模型、数据与训练方案的 scaling law</strong></summary>

[Kaplan et al. (2020)](https://arxiv.org/html/2001.08361v1#S1.F1) 的实验展示了计算量、数据量与模型规模上的幂律关系（见[图](#scaling-law-overview)）。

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

把拟合曲线延伸到已有观测范围之外很容易，难的是判断什么时候可以相信它。模型、数据和训练方案都可能改变这些规律，如[图](#scaling-frontier-triptych)所示。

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
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 456" role="img" aria-label="Mircea 等人论文的图 2：14M–472M 模型在 warmup 后采用 constant learning rate 的 log–log loss 曲线及分段幂律拟合。" style="display:block;width:100%;height:330px;margin:0;">
          <image href="./assets/images/mircea-2025-constant-lr.svg" width="278.56315" height="411.96699" transform="translate(13.973956 16.79999)" />
        </svg>
      </a>
    </div>
    <div style="min-width:0;text-align:center;">
      <p style="margin:0 0 8px;font-size:0.85em;font-weight:600;">warmup + cosine decay</p>
      <a href="https://arxiv.org/html/2506.05447v1#A3.SS3" aria-label="查看 Mircea 等人的图 29 及 learning rate 对比">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 456" role="img" aria-label="Mircea 等人论文的图 29：采用余弦 learning rate 衰减的 log–log loss 曲线及分段幂律拟合；14M–472M 模型在训练后期的拟合斜率更陡。" style="display:block;width:100%;height:330px;margin:0;">
          <image href="./assets/images/mircea-2025-cosine-lr.svg" width="216" height="360" transform="matrix(1.3333333333333333 0 0 1.25 2.4 1.5)" />
        </svg>
      </a>
    </div>
  </div>
  <figcaption><strong>schedule 改变，拟合指数也会改变。</strong><a href="https://arxiv.org/html/2506.05447v1#A3.SS3">Mircea et al. (2025), Figures 2 and 29</a>。</figcaption>
</figure>

比较[图](#learning-rate-scaling-exponents)两个面板中的 144M 模型：cosine decay 将训练后期的拟合指数从 **0.023 提高到 0.036**。拟合斜率不仅取决于模型和数据，也取决于训练 schedule。

</details>

## 从预测一条轨迹，到理解它的位置
{: #from-explanation-to-prediction}

同一次 300M 拟合做了两件可以分别核对的事。把训练方案从 8-1-1 换成 WSD，它给出的 loss 预测可以与新轨迹逐点比较。把拟合出的两个指数放到随机特征模型的相图上，它又给出了这次训练与其他模型可比较的位置。把已有的响应规律用于一次新的训练干预，就是这里所说的简化模型与大模型的对齐。

简化模型解释了为什么 \\(q_{\mathcal K}=1\\) 是一条特殊的边界。多种语料、两种峰值学习率以及多个训练阶段得到的基准和 checkpoint 拟合在它附近聚集。Muon、全程 cosine 和改变幅度约束的结果，也标出了这个观察的适用范围。直接在不同训练阶段注入一次可控扰动，测量它对后续 loss 的影响，能独立检验这些拟合指数究竟捕捉到了怎样的记忆。

## 论文、代码与延伸阅读
{: #further-reading}

本文基于 Yichen Wang、Fanghui Liu 与 Yudong Chen 合作的 [*From Spectra to Joint Schedules in LLM Pre-training: 3+3(+2) Scaling-Law Regimes*](https://arxiv.org/abs/2609.40148)。[论文代码与实验](https://github.com/yichenblue/spectra-to-schedules-in-pretraining)。

- [Paquette et al. (2024), *4+3 Phases of Compute-Optimal Neural Scaling Laws*](https://proceedings.neurips.cc/paper_files/paper/2024/hash/1dccfc3ee01871d05e33457c61037d59-Abstract-Conference.html)。可解析谱模型与计算最优相图。
- [Hu et al. (2024), *MiniCPM*](https://arxiv.org/abs/2404.06395)。WSD 与学习率衰减阶段的 loss 响应。
- [Smith et al. (2018), *Don’t Decay the Learning Rate, Increase the Batch Size*](https://arxiv.org/abs/1711.00489)。
- [Li et al. (2025), *Functional Scaling Laws in Kernel Regression: Loss Dynamics and Learning Rate Schedules*](https://arxiv.org/abs/2509.19189)。

背景阅读见 [Kaplan et al. (2020)](https://arxiv.org/abs/2001.08361) 和 [Hoffmann et al. (2022)](https://arxiv.org/abs/2203.15556)。
