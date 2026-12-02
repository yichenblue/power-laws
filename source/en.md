---
layout: single
title: "Beyond Power Laws: From Explaining Learning Curves to Predicting LLM Training"
date: 2026-09-28
permalink: /posts/power-laws/
redirect_from:
  - /posts/when-do-learning-curves-follow-power-laws/
  - /posts/power-laws-have-a-clock/
excerpt: "Can a learning curve fitted on one schedule predict what happens under another? A test in 300M nanoGPT leads back to the spectral origins of power laws and the memory of SGD noise."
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
  # Approximate prose-reading times at the site's 160 words/minute.
  # Excludes mathematical source; optional details are counted separately.
  main_minutes: 21
  optional_minutes: 24
  sections:
    - title: "Why can loss fall faster when the learning rate goes down?"
      id: why-loss-drops-when-learning-rate-falls
    - title: "Why can one disturbance affect loss many steps later?"
      id: why-sgd-has-memory
    - title: "How can exponentially decaying directions add up to a power law?"
      id: where-power-law-decay-comes-from
    - title: "Two quantities control learning progress and noise injection"
      id: how-data-and-schedules-change-loss
      subsections:
        - title: "How does the lifetime of a disturbance constrain the schedule?"
          id: three-kinds-of-memory
        - title: "Annealing reduces new noise while earlier noise persists"
          id: how-training-schedules-transform-the-response
    - title: "Back to the language model: change the schedule to test the prediction"
      id: from-theory-to-llm-pretraining
      subsections:
        - title: "Can two implementations follow the same path?"
          id: two-implementations-of-the-same-ratio-path
        - title: "When the path changes, can the same parameters predict the loss?"
          id: fit-one-schedule-and-predict-another
    - title: "Why is the fitted memory exponent so close to one?"
      id: why-does-the-memory-exponent-keep-landing-near-one
    - title: "From explaining a curve to testing a prediction"
      id: from-explanation-to-prediction
    - title: "Paper, code, and further reading"
      id: further-reading
toc: true
toc_sticky: true
classes: wide
header:
  teaser: /images/power-laws-have-a-clock/main-fig2-loss.png
---

[Paper (arXiv)](https://arxiv.org/abs/2609.40148) · [Code (GitHub)](https://github.com/yichenblue/spectra-to-schedules-in-pretraining) · [中文版](./zh.html)
{: .research-links}

Yichen Wang · Fanghui Liu · Yudong Chen

Suppose a language model has reached a checkpoint. You could lower its learning rate, increase its batch size, or leave both alone. Can you predict what will happen to validation loss before paying to run each continuation?
{: .research-lead #introduction}

A power law fitted to the training curve tells us how fast loss fell on the way to this checkpoint. A change in the schedule can alter both the slope and the shape of the curve. To predict what happens next, we need to know which parts of the response carry over when we change how the model trains.

<figure id="training-clock-animation" class="research-interactive-figure">
  <div data-training-clock data-clock-src="./assets/data/training-clock.json" data-lang="en">
    <img class="training-clock__fallback" src="./assets/images/training-clock-static.svg" alt="The paired WSD and 8-1-1 validation trajectories in intrinsic time; select a stage to compare clocks, fits, and frozen predictions." width="800" height="460" loading="eager" fetchpriority="high" decoding="async">
  </div>
  <figcaption id="training-clock-setup"><strong>Figure 1.</strong> We trained 300M nanoGPT with SGD at constant learning rate and batch size (gray). Four runs branch from the same checkpoint under two schedules, 8-1-1 (two drops, orange) and WSD (gradual decay, blue). Within each pair, the darker curve lowers the learning rate at fixed batch size. The lighter curve holds the learning rate fixed and increases the batch size by the matching factor, giving both runs the same \(B/\eta\). Switch from steps to cumulative learning rate (intrinsic time) and the two validation loss curves of each color nearly overlap. Following <a href="https://arxiv.org/html/2509.19189v4#S6.SS2">Li et al. (2025)</a>, we fit FSL using only the darker orange 8-1-1 curve. With those parameters fixed, switching only the input schedule to WSD lets the model predict the WSD validation loss trajectory as well (long blue dashes).</figcaption>
</figure>

The long blue dashes in Figure 1 predict WSD using parameters fitted on 8-1-1. The runs share their entire history up to the fork. The test is what happens **after** they diverge.

The idea behind this prediction is simple. Training removes some of the error the model started with, while each stochastic gradient introduces a new disturbance. Today's loss reflects both the signal the model has yet to learn and the effects of earlier disturbances. Learning rate and batch size can change the balance between them.

We first study this mechanism in a random-feature model whose training dynamics we can calculate, then test its predictions in a language model. Two questions guide us. When does a power law emerge? If we change the training schedule, what do we need to know to predict the new loss curve?

## Why can loss fall faster when the learning rate goes down?
{: #why-loss-drops-when-learning-rate-falls}

During warmup–stable–decay (WSD) training, the learning rate stays constant after warmup, then falls near the end. In the [MiniCPM experiments](https://arxiv.org/abs/2404.06395), loss had been falling slowly before it bent sharply downward as the learning rate fell. Why would taking smaller steps make loss fall faster?

A minibatch gradient moves the parameters toward a better fit, but sampling a finite batch also perturbs that update. A lower learning rate both slows the full-gradient update and reduces the size of the random perturbation. When the benefit of adding less noise outweighs the cost of slower progress, loss can fall faster. A steeper curve alone cannot tell us how much of that improvement came from learning the signal.

<figure class="checkpoint-decay research-interactive-figure" id="checkpoint-decay" data-checkpoint-decay data-source="./assets/data/checkpoint-decay.json?v=20261126" data-adam-source="./assets/data/checkpoint-decay-adam.json?v=20261201" data-lang="en">
  <div class="checkpoint-decay__fallback"><img src="./assets/images/checkpoint-decay-static.svg" width="780" height="480" alt="SGD validation loss and learning rate for four 8-1-1 branches of a 124M nanoGPT trained on OpenWebText."></div>
  <div class="checkpoint-decay__interactive" hidden></div>
  <figcaption><strong>Learning-rate decay changes loss at different training stages.</strong> We trained a 124M nanoGPT on OpenWebText with SGD and Adam. Each optimizer branches from its own constant-LR run at the same four token counts. Select a checkpoint to compare losses as the learning rate drops.</figcaption>
</figure>

<details markdown="1">
<summary>Experiment details</summary>

Both runs use the same initialization, training tokens, batch size of 16, and validation set of 1,024 contexts. The peak learning rate is 0.1 for plain SGD and 0.0003 for Adam. The branches start at 0.65B, 1.30B, 2.60B, and 5.20B tokens. Each 8-1-1 schedule spends 80%, 10%, and 10% of its horizon at nominal fractions 1, 1/√10, and 1/10 of peak LR. The lower panel shows the executed segment means. In Both mode it divides each rate by that optimizer’s peak.

The overview starts at 0.4B tokens. The solid marker reads the measured branch loss. The hollow marker reads the nearest constant-LR observation at its own token count. Both constant-LR runs end at 5.20B. Drop since fork equals the branch loss at its checkpoint minus its current loss. [SGD observations and token grid](./assets/data/checkpoint-decay.json) · [Adam observations on the same grid](./assets/data/checkpoint-decay-adam.json).

</details>

This distinction matters whenever we interpret a scaling exponent. Kaplan and Chinchilla fitted empirical power laws to help allocate model size and training data at a given compute budget. Here we look at the individual training runs that go into such comparisons. Even with the model and the data source fixed, how much can the schedule change the curve? [Kaplan et al. (2020)](https://arxiv.org/abs/2001.08361) · [Hoffmann et al. (2022)](https://arxiv.org/abs/2203.15556)

<details id="scaling-law-background" markdown="1">
<summary><strong>Background: scaling laws across models, data, and training recipes</strong></summary>

The experiments of [Kaplan et al. (2020)](https://arxiv.org/html/2001.08361v1#S1.F1) illustrate the power-law patterns observed across compute, dataset size, and model size:

<figure id="scaling-law-overview" style="display:block;max-width:680px;margin:1.4em auto;">
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0;background:#fff;padding:6px;border-radius:4px;">
    <!-- Preserve the original unequal panel boundaries and a shared scale when stacking. -->
    <div style="overflow:hidden;min-width:0;width:100%;max-width:260px;margin:0 auto;">
      <img src="./assets/images/kaplan-2020-scaling-laws.svg" alt="Kaplan et al. compute scaling: pale training trajectories and their efficient frontier follow a power-law trend." style="display:block;width:283.201761%;max-width:none;height:auto;margin:0;clip-path:inset(0 64.689485% 0 0);">
    </div>
    <div style="overflow:hidden;min-width:0;width:100%;max-width:260px;margin:0 auto;">
      <img src="./assets/images/kaplan-2020-scaling-laws.svg" alt="Kaplan et al. dataset scaling: test loss decreases regularly as dataset size increases." style="display:block;width:283.201761%;max-width:none;height:auto;margin:0;clip-path:inset(0 31.599757% 0 35.310515%);transform:translateX(-34.200121%);">
    </div>
    <div style="overflow:hidden;min-width:0;width:100%;max-width:260px;margin:0 auto;">
      <img src="./assets/images/kaplan-2020-scaling-laws.svg" alt="Kaplan et al. parameter scaling: test loss follows an approximate power law in non-embedding parameter count." style="display:block;width:283.201761%;max-width:none;height:auto;margin:0;clip-path:inset(0 0 0 68.400243%);transform:translateX(-66.544864%);">
    </div>
  </div>
  <figcaption><strong>Regular scaling across compute, data, and model size.</strong> <a href="https://arxiv.org/html/2001.08361v1#S1.F1">Kaplan et al. (2020), Figure 1</a>.</figcaption>
</figure>

At a fixed compute budget, a larger model leaves fewer tokens for training. Chinchilla ([Hoffmann et al. (2022)](https://arxiv.org/html/2203.15556v1#S3.SS3)) captures this trade-off by fitting a **power-law scaling law** for the final loss of a model with \\(N\\) parameters trained on \\(D\\) tokens:

$$
L(N,D)\approx L_\infty+\frac{A_N}{N^\alpha}+\frac{A_D}{D^\beta}.
$$

Here \\(L_\infty\\) is the fitted loss floor. The two excess-loss terms decay as power laws: \\(N^{-\alpha}\\) in model size and \\(D^{-\beta}\\) in training tokens, with fitted amplitudes \\(A_N,A_D\\) and exponents \\(\alpha,\beta\\).

Extending a fitted curve beyond the observed range is easy; knowing when to trust it is harder. Models, data, and training recipes can all change these relationships.

In the synthetic regression experiment of [Qiu et al. (2024)](https://www.opt-ml.org/papers/2024/paper78.pdf#page=6), MLPs learning a target with an exponential frequency distribution produce a compute–loss frontier that is not well described by a power law. The training recipe matters too. In the language-model experiments of [Porian et al. (2024)](https://arxiv.org/html/2406.19146v4#A9), a power law extrapolates well under a tuned recipe, but poorly under other recipes.

<figure id="scaling-frontier-triptych" class="research-frontier-triptych">
  <div class="research-frontier-triptych__scroll" role="region" aria-label="Three compute-frontier panels; scroll horizontally on narrow screens" tabindex="0">
    <div class="research-frontier-triptych__panels">
      <a id="task-dependent-scaling-frontier" class="research-frontier-triptych__panel" href="./assets/images/qiu-2024-no-power-law.png" aria-label="View the full-size Qiu Figure 3(c) crop">
        <span class="research-frontier-triptych__title">(a) Synthetic regression</span>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 26 636 479" role="img" aria-label="Qiu Figure 3(c): the synthetic MLP compute–loss frontier departs from the dashed best power-law fit.">
          <image href="./assets/images/qiu-2024-no-power-law.png" width="636" height="615" />
        </svg>
      </a>
      <a id="training-dependent-scaling-frontier" class="research-frontier-triptych__panel" href="./assets/images/porian-2024-training-recipes.png" aria-label="View the full-size Porian Figure 19 crop">
        <span class="research-frontier-triptych__title">(b) Optimizer tuning (no decay)</span>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 44 580 544" role="img" aria-label="Porian Figure 19, tuned optimizer without decay: higher-compute optimal losses track the power-law extrapolation.">
          <image href="./assets/images/porian-2024-training-recipes.png" width="1160" height="598" />
        </svg>
      </a>
      <a class="research-frontier-triptych__panel" href="./assets/images/porian-2024-training-recipes.png" aria-label="View the full-size Porian Figure 19 crop">
        <span class="research-frontier-triptych__title">(c) Cosine decay</span>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="580 44 580 544" role="img" aria-label="Porian Figure 19, cosine decay: higher-compute optimal losses depart from the power-law extrapolation.">
          <image href="./assets/images/porian-2024-training-recipes.png" width="1160" height="598" />
        </svg>
      </a>
    </div>
  </div>
  <div class="research-frontier-triptych__hint">Scroll sideways to view all three panels; select a panel to enlarge.</div>
  <figcaption><strong>Power-law fits across tasks and training recipes.</strong> (a) Synthetic MLP regression; dashed line: best power-law fit. Cropped from <a href="https://www.opt-ml.org/papers/2024/paper78.pdf#page=6">Qiu et al. (2024), Figure 3(c)</a>. (b–c) Estimated optimal language-model loss versus compute; open markers: optimal-loss estimates; dashed lines: extrapolation. Cropped from <a href="https://arxiv.org/pdf/2406.19146v4#page=28">Porian et al. (2024), Figure 19</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
</figure>

For a single model, loss within a given training phase can be fitted as

$$
L(t)\approx a\,t^{-p},
$$

where \\(t\\) counts training steps, \\(a\\) is the fitted amplitude, and \\(p\\) is the phase's decay exponent. To see how training affects \\(p\\), compare runs with different learning-rate schedules.

[Mircea et al. (2025)](https://arxiv.org/html/2506.05447v1#A3.SS3) compared separate runs with the same architecture, data, and other settings: one used warmup followed by a constant learning rate; the other used warmup followed by cosine decay.

<figure id="learning-rate-scaling-exponents" style="display:block;max-width:620px;margin:1.4em auto;">
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;background:#fff;padding:8px;border-radius:4px;">
    <div style="min-width:0;text-align:center;">
      <p style="margin:0 0 8px;font-size:0.85em;font-weight:600;">Warmup + constant LR</p>
      <a href="https://arxiv.org/html/2506.05447v1#S2.F2" aria-label="View Figure 2 in Mircea et al.">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 456" role="img" aria-label="Figure 2: log–log loss curves and broken-power-law fits, with constant learning rate after warmup for the 14M–472M models." style="display:block;width:100%;height:330px;margin:0;">
          <image href="./assets/images/mircea-2025-constant-lr.svg" width="278.56315" height="411.96699" transform="translate(13.973956 16.79999)" />
        </svg>
      </a>
    </div>
    <div style="min-width:0;text-align:center;">
      <p style="margin:0 0 8px;font-size:0.85em;font-weight:600;">Warmup + cosine decay</p>
      <a href="https://arxiv.org/html/2506.05447v1#A3.SS3" aria-label="View Figure 29 and the learning-rate comparison in Mircea et al.">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 456" role="img" aria-label="Figure 29: log–log loss curves and broken-power-law fits with cosine learning-rate decay; the 14M–472M models have steeper fitted late-training slopes." style="display:block;width:100%;height:330px;margin:0;">
          <image href="./assets/images/mircea-2025-cosine-lr.svg" width="216" height="360" transform="matrix(1.3333333333333333 0 0 1.25 2.4 1.5)" />
        </svg>
      </a>
    </div>
  </div>
  <figcaption><strong>Changing the schedule changes the fitted exponent.</strong> <a href="https://arxiv.org/html/2506.05447v1#A3.SS3">Mircea et al. (2025), Figures 2 and 29</a>.</figcaption>
</figure>

Compare the 144M model across the two panels: cosine decay raises its fitted late-training exponent from **0.023 to 0.036**. The fitted slope depends on the training schedule, not just the model and dataset.

</details>

## Why can one disturbance affect loss many steps later?
{: #why-sgd-has-memory}

Let \\(\eta_t\\) be the learning rate, \\(B_t\\) the batch size, and \\(\xi_t\\) the error in the minibatch estimate of the population gradient. With fresh, independent samples, one SGD update is

$$
\theta_{t+1}
=\theta_t-\eta_t\nabla\mathcal L(\theta_t)-\eta_t\xi_t,
\qquad
\mathbb E_t[\xi_t]=0,
\qquad
\operatorname{Cov}_t(\xi_t)=\frac{\Sigma(\theta_t)}{B_t}.
$$

Here \\(\Sigma(\theta_t)\\) is the covariance of a single-example gradient, conditional on the current parameters. The perturbation is \\(-\eta_t\xi_t\\). Its covariance scales as \\(\eta_t^2/B_t\\), because the minus sign occurs twice in the covariance product.

The next update starts from parameters that already include this perturbation. So does the update after that. We use **memory** to mean how much a disturbance introduced at one step still affects a later loss.

To calculate that effect, we use linear random features. A fixed random map transforms the input, and SGD trains only the output weights. With Gaussian inputs, squared loss, and online SGD, the expected prediction risk conditional on the representation obeys the exact recursion

$$
R_t=F_t+\sum_{s<t}K_{t,s}\bigl(R_s+\sigma^2\bigr).
$$

The **forcing** \\(F_t\\) propagates the initial target error without stochastic feedback. The **memory kernel** \\(K_{t,s}\\) carries an error injection from step \\(s\\) to step \\(t\\). There are two sources for that injection, the remaining prediction error \\(R_s\\) and the label-noise variance \\(\sigma^2\\). Minibatch sampling can therefore generate memory even with perfectly clean labels.

So far we have assumed no power laws. The recursion separates three questions we can investigate independently. How does an existing error fade? How does a new one enter? How long do its effects persist? In an LLM the features themselves change during training. We will test whether this response structure helps predict its loss.

<details markdown="1">
<summary>How the forcing–memory description relates to more general SGD and to bias–variance</summary>

A small-noise expansion lets us add up these effects. Write \\(F(n)\\) for the noise-free validation loss and \\(K(n,s)\\) for the response at update \\(n\\) to noise injected at update \\(s\\):

$$
\mathbb E L_{\mathrm{val}}(\theta_n)
\approx
\underbrace{F(n)}_{\text{baseline learning}}
+\sum_{s<n}
\underbrace{\frac{\eta_s^2}{B_s}}_{\text{injected variance scale}}
\underbrace{K(n,s)}_{\text{effect on the final loss}}.
$$

The first term follows full-gradient updates from the same initialization and with the same learning-rate schedule; the sum collects the effects of minibatch noise. This is the starting point of the **forcing–memory decomposition**.

<details markdown="1">
<summary><strong>Derivation: how SGD noise affects later loss</strong></summary>

Fix a horizon \\(n\\), an initialization \\(\theta_0\\), and deterministic schedules \\((\eta_t,B_t)\\). Let \\(\theta_t\in\mathbb R^p\\) be the parameters before update \\(t\\). Each update uses fresh i.i.d. examples from the same data distribution. Assume the smoothness and moment bounds required by the expansions below.

**1. The size of the sampling noise.** For the model \\(f_\theta\\) and per-example loss \\(\ell(f_\theta;z)\\), write \\(\mathcal L(\theta)=\mathbb E_z[\ell(f_\theta;z)]\\) and \\(g(\theta;z)=\nabla_\theta\ell(f_\theta;z)\\). At update \\(t\\), let \\(z_{t,i}\\) be the \\(i\\)-th example in the batch. The minibatch gradient \\(\widehat g_t\\) and its sampling error \\(\xi_t\\) are

$$
\widehat g_t=\frac1{B_t}\sum_{i=1}^{B_t}g(\theta_t;z_{t,i}),
\qquad
\xi_t=\widehat g_t-\nabla\mathcal L(\theta_t).
$$

Let \\(\mathbb E_t\\) denote expectation conditional on the training history, and \\(\mathbb E\\) expectation over all batches. Define the single-example gradient covariance \\(\Sigma(\theta)=\operatorname{Cov}_z(g(\theta;z))\\). Conditional independence of the examples gives

$$
\mathbb E_t[\xi_t]=0,
\qquad
\mathbb E_t[\xi_t\xi_t^{\!\top}]
=\frac1{B_t^2}\sum_{i=1}^{B_t}\Sigma(\theta_t)
=\frac{\Sigma(\theta_t)}{B_t}.
$$

The parameter perturbation is \\(h_t=-\eta_t\xi_t\\), so \\(\mathbb E_t\lVert h_t\rVert^2=\eta_t^2\operatorname{Tr}\Sigma(\theta_t)/B_t\\). This separates the schedule-dependent variance scale, \\(\eta_t^2/B_t\\), from the state-dependent gradient covariance.

**2. How one perturbation travels through later updates.** Define the full-gradient update map \\(D_t\\) and its reference trajectory \\(\bar\theta_t\\):

$$
D_t(\theta)=\theta-\eta_t\nabla\mathcal L(\theta),
\qquad
\bar\theta_{t+1}=D_t(\bar\theta_t),
\qquad
\bar\theta_0=\theta_0.
$$

Inject \\(h_s=-\eta_s\xi_s\\) at a single update \\(s\\), using full-gradient updates otherwise. Let \\(\delta_t^{(s)}\\) be the displacement from \\(\bar\theta_t\\). With a locally Lipschitz Hessian, subtracting the two updates and expanding for \\(t\ge s+1\\) gives

$$
\begin{aligned}
\delta_{t+1}^{(s)}
&=D_t(\bar\theta_t+\delta_t^{(s)})-D_t(\bar\theta_t)\\
&=\left[I-\eta_t\nabla^2\mathcal L(\bar\theta_t)\right]\delta_t^{(s)}
+O\!\left(\eta_t\|\delta_t^{(s)}\|^2\right).
\end{aligned}
$$

Starting from \\(\delta_{s+1}^{(s)}=-\eta_s\xi_s\\) and retaining the linear term gives

$$
\delta_n^{(s)}\approx-\eta_s A_{n-1}\cdots A_{s+1}\xi_s,
\qquad
A_t=I-\eta_t\nabla^2\mathcal L(\bar\theta_t).
$$

Here \\(A_t\\) is the update Jacobian along the reference trajectory. The product describes how later updates reshape the original perturbation; the empty product is \\(I\\).

**3. How the perturbation changes the final loss.** Let \\(L_{\mathrm{val}}\\) be the validation loss. Define \\(G_{n,s}(\theta)\\) as the final validation loss obtained by starting from \\(\theta\\) at update \\(s\\) and following the remaining full-gradient updates:

$$
G_{n,s}(\theta)
=L_{\mathrm{val}}\!\left((D_{n-1}\circ\cdots\circ D_s)(\theta)\right),
\qquad
G_{n,n}(\theta)=L_{\mathrm{val}}(\theta).
$$

By construction, \\(G_{n,s}=G_{n,s+1}\circ D_s\\).

Write \\(\Psi=D_{n-1}\circ\cdots\circ D_{s+1}\\) for the map from parameters after update \\(s\\) to final parameters, with coordinates \\(\Psi_i\\). Then \\(G_{n,s+1}=L_{\mathrm{val}}\circ\Psi\\), and the second-order chain rule gives

$$
\begin{aligned}
\nabla^2G_{n,s+1}(\theta)
={}&\left[\frac{\partial\Psi}{\partial\theta}(\theta)\right]^{\!\top}
\nabla^2L_{\mathrm{val}}(\Psi(\theta))\,\frac{\partial\Psi}{\partial\theta}(\theta)\\
&+\sum_{i=1}^{p}
\partial_i L_{\mathrm{val}}(\Psi(\theta))\,\nabla^2\Psi_i(\theta).
\end{aligned}
$$

At \\(\bar\theta_{s+1}\\), the remaining updates end at \\(\bar\theta_n\\), and \\(\frac{\partial\Psi}{\partial\theta}\\) equals \\(A_{n-1}\cdots A_{s+1}\\). Substituting gives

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

The propagation matrices thus enter the curvature of the future loss. The first term measures how loss responds to the spread in final parameters. The second captures the shift in their mean caused by nonlinear updates: a mean-zero perturbation need not remain mean-zero after nonlinear propagation. Both contribute at second order, so both must be retained.

Return to the actual SGD trajectory and define \\(\theta_s^+=D_s(\theta_s)\\), the state after the full-gradient part of update \\(s\\). Since \\(\theta_{s+1}=\theta_s^+ +h_s\\), a conditional Taylor expansion gives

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

The linear term vanishes because \\(\mathbb E_s[h_s]=0\\), and the second equality uses \\(\mathbb E_s[h_sh_s^{\top}]=\eta_s^2\Sigma(\theta_s)/B_s\\). The higher-order remainder is controlled by third derivatives of the future loss along the segment from \\(\theta_s^+\\) to \\(\theta_s^+ +h_s\\).

**4. Adding the effects of all updates.** A telescoping sum cancels the intermediate future-loss values, leaving the difference between the final SGD loss and the noise-free baseline:

$$
\begin{aligned}
L_{\mathrm{val}}(\theta_n)-G_{n,0}(\theta_0)
&=\sum_{s<n}\left[G_{n,s+1}(\theta_{s+1})-G_{n,s}(\theta_s)\right]\\
&=\sum_{s<n}\left[
G_{n,s+1}(\theta_s^+ +h_s)-G_{n,s+1}(\theta_s^+)
\right].
\end{aligned}
$$

Taking expectations, define the noise-free baseline \\(F(n)=G_{n,0}(\theta_0)\\) and the response coefficient

$$
K(n,s)
:=\frac12\mathbb E\!\left[
\operatorname{Tr}\!\left(
\Sigma(\theta_s)\nabla^2G_{n,s+1}(D_s(\theta_s))
\right)\right].
$$

Let \\(\mathcal E_n\\) collect the expected higher-order remainders over all updates. Inserting the expansion from step 3 gives

$$
\mathbb E L_{\mathrm{val}}(\theta_n)
=F(n)
+\sum_{s<n}\frac{\eta_s^2}{B_s}K(n,s)
+\mathcal E_n.
$$

Earlier noise has not been removed from this calculation: \\(\theta_s\\) already depends on all preceding batches. The average defining \\(K(n,s)\\) therefore includes how earlier noise changes the state reached at update \\(s\\).

**5. The error left by the approximation.** Let \\(M_{n,s}\\) uniformly bound \\(\|\nabla^3G_{n,s+1}\|\\) along the Taylor segments, over the sampled histories under consideration. Then

$$
|\mathcal E_n|
\le\frac16\sum_{s<n}
M_{n,s}\eta_s^3\mathbb E\|\xi_s\|^3.
$$

Omitting \\(\mathcal E_n\\) gives the response approximation in the main text. At fixed horizon, scaling the sampling noise by \\(\epsilon\\) makes the retained contribution quadratic in \\(\epsilon\\) to leading order, while the remainder is \\(O(\epsilon^3)\\), under uniform derivative and third-moment bounds.

The calculation tells us what \\(K(n,s)\\) measures: how noise added at update \\(s\\) affects loss at update \\(n\\), including the effects of the states reached during training. Describing how that response changes over time by a power law with a positive decay exponent requires further modeling. The next sections explain how the spectral model produces such a law and how the LLM experiments test whether it predicts loss under a new schedule.

</details>

**Bias–variance gives another grouping of the same dynamics.** Consider a target the model can represent, and assume label noise is independent of the input and has mean zero. Following the decomposition by error source in [Zou et al. (2021)](https://arxiv.org/html/2103.12692v3#S4.SS2), write \\(B_t\\) for the error from clean-label SGD and \\(V_t\\) for the error driven by label noise from zero initial error. Only in this comparison, \\(B_t\\) denotes bias rather than batch size. At every step,

$$
\begin{aligned}
R_t
&=\underbrace{F_t+\sum_{s<t}K_{t,s}B_s}_{\text{source bias }B_t}
+\underbrace{\sum_{s<t}K_{t,s}(V_s+\sigma^2)}_{\text{source variance }V_t}\\[6pt]
&=\underbrace{F_t}_{\text{forcing}}
+\underbrace{\sum_{s<t}K_{t,s}(B_s+V_s+\sigma^2)}_{\text{memory}}.
\end{aligned}
$$

The first line separates error sources: the initial error and its sampling effects, or label noise and its subsequent effects. The second separates forcing from the accumulated effects of history. In particular, \\(\sum_{s<t}K_{t,s}B_s\\) belongs to bias in the first line and memory in the second. Clean labels make \\(V_t=0\\), but do not remove this part of the memory term. The two decompositions group the same effects differently; memory is not the same as label-noise variance.

<details markdown="1">
<summary><strong>Derivation: relating bias–variance to forcing–memory</strong></summary>

Use the Gaussian random feature model, realizable target, and label-noise assumptions from the main text, fixing the features, input distribution, and predetermined learning-rate and batch-size schedules. Here \\(K_{t,s}\\) does not depend on the initial error or label-noise variance, so the following two processes use the same kernel.

**1. Remove label noise and retain minibatch sampling.** Keep the original initialization and set \\(\sigma^2=0\\). The Volterra equation gives the error of clean-label SGD:

$$
B_t=F_t+\sum_{s<t}K_{t,s}B_s.
$$

Source bias therefore includes the sampling effects of clean-label training as well as \\(F_t\\).

**2. Remove the initial error and retain label noise.** Starting from zero initial prediction error makes the forcing term zero, giving

$$
V_t=\sum_{s<t}K_{t,s}(V_s+\sigma^2).
$$

Zero initial error means that the model already makes the correct noise-free predictions at the start of training; it does not mean initializing the parameters to zero. This process isolates label noise and its subsequent effects.

**3. Add the two recurrences.** This gives

$$
B_t+V_t
=F_t+\sum_{s<t}K_{t,s}(B_s+V_s+\sigma^2).
$$

This is the same recurrence as for \\(R_t\\). Since \\(B_0=R_0\\), \\(V_0=0\\), and each step depends only on earlier times, induction gives \\(R_t=B_t+V_t\\). Substituting the expression for \\(B_t\\) yields the two groupings in the main text.

</details>

</details>

## How can exponentially decaying directions add up to a power law?
{: #where-power-law-decay-comes-from}

<span id="different-directions-learn-at-different-speeds"></span>

Consider the existing error before introducing any new noise. In a quadratic loss, each direction of curvature has its own learning speed. For the same parameter error, a steep direction produces a larger gradient and the error shrinks faster, provided the step size is small and stable. A flat direction takes longer.

<figure id="fast-slow-landscape" class="research-interactive-figure curvature-landscape" data-curvature-landscape data-lang="en">
  <a class="curvature-landscape__fallback" href="./assets/images/fast-slow-landscape.png" aria-label="Enlarge the landscape illustration of fast and slow directions">
    <img src="./assets/images/fast-slow-landscape.png" alt="Left: a steep blue cross-section and a flatter orange cross-section of the same quadratic loss landscape. Right: the two directions at the same scale, starting from the same parameter error and taking four full-gradient updates at the same learning rate. The error shrinks much more in the blue direction than in the orange direction." width="2271" height="1091" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;">
  </a>
  <div class="curvature-landscape__interactive" hidden></div>
  <figcaption><strong>Figure 2. The same step size removes a larger fraction of error in the steeper direction.</strong> <span class="curvature-landscape__interactive-note">Thick colored paths show completed updates; open circles mark the starting points.</span></figcaption>
</figure>

Write \\(\lambda\\) for a direction's curvature and \\(T_t=\sum_{s<t}\eta_s\\) for **intrinsic time**, the learning rate accumulated over the updates. A small full-gradient step multiplies the error by \\(1-\eta_t\lambda\\), so by time \\(T\\) its squared error has decayed approximately as \\(\exp(-2\lambda T)\\). In Figure 2, advance both directions through the same updates and watch how much error remains in each.

<details markdown="1">
<summary><strong>Derivation: how curvature sets error-decay rates</strong></summary>

**1. From squared loss to the gradient.** Let \\(\phi(x)\\) be the fixed feature vector for input \\(x\\), \\(y\\) its target, and \\(a\\) the trainable weights. Define the population squared loss and its Hessian:

$$
\mathcal L(a)=\frac12\mathbb E\!\left[(a^\top\phi(x)-y)^2\right],
\qquad
H=\mathbb E[\phi(x)\phi(x)^\top].
$$

For a minimizer \\(a_\star\\), the condition \\(\nabla\mathcal L(a_\star)=0\\) gives \\(\mathbb E[\phi(x)y]=Ha_\star\\). Hence

$$
\nabla\mathcal L(a)
=\mathbb E\!\left[\phi(x)(a^\top\phi(x)-y)\right]
=H(a-a_\star).
$$

The gradient is the remaining parameter error transformed by \\(H\\). This identity is exact for squared loss with fixed features.

**2. From the gradient to error dynamics.** First consider full-gradient training, without batch-sampling noise. With learning rate \\(\eta_t\\) and parameter error \\(e_t=a_t-a_\star\\), the update becomes

$$
\begin{aligned}
a_{t+1}&=a_t-\eta_t\nabla\mathcal L(a_t),\\
e_{t+1}&=e_t-\eta_tHe_t=(I-\eta_tH)e_t.
\end{aligned}
$$

Let \\((\lambda_j,u_j)\\) be an orthonormal eigensystem of the symmetric matrix \\(H\\), and define \\(\rho_{j,t}=u_j^\top e_t\\). Projecting the update onto \\(u_j\\) gives

$$
\begin{aligned}
\rho_{j,t+1}
&=u_j^\top(I-\eta_tH)e_t\\
&=(1-\eta_t\lambda_j)\rho_{j,t},
\qquad Hu_j=\lambda_j u_j.
\end{aligned}
$$

Along direction \\(u_j\\), the gradient is \\(\lambda_j\\) times the remaining error. In the small-step regime, one update therefore removes a fraction \\(\eta_t\lambda_j\\) of that error.

**3. From the recurrence to a learning time scale.** Iterating from the initial error \\(\rho_{j,0}\\) gives

$$
\rho_{j,t}
=\rho_{j,0}\prod_{s<t}(1-\eta_s\lambda_j).
$$

For \\(\eta_s\lambda_j\ll1\\), using \\(\log(1-x)\approx-x\\) yields the intrinsic-time approximation

$$
\rho_{j,t}\approx\rho_{j,0}e^{-\lambda_jT_t},
\qquad
T_t=\sum_{s<t}\eta_s.
$$

For \\(\lambda_j>0\\), let \\(T_{\mathrm{learn},j}\\) denote the intrinsic time needed to reduce the error magnitude by a fixed factor, and \\(t_{\mathrm{learn},j}\\) the corresponding number of updates. At constant learning rate \\(\eta\\),

$$
T_{\mathrm{learn},j}\asymp\frac1{\lambda_j},
\qquad
t_{\mathrm{learn},j}\asymp\frac1{\eta\lambda_j}.
$$

Large eigenvalues mean short learning times; small eigenvalues mean persistent errors. At time \\(T\\), modes with \\(\lambda_jT\gg1\\) have largely decayed, while those with \\(\lambda_jT\ll1\\) remain close to their initial values.

**4. From directional errors to loss.** The excess squared loss is

$$
\begin{aligned}
\mathcal L(a_t)-\mathcal L(a_\star)
&=\frac12e_t^\top He_t
=\frac12\sum_j\lambda_j\rho_{j,t}^2\\
&\approx\frac12\sum_j\lambda_j\rho_{j,0}^2e^{-2\lambda_jT_t}.
\end{aligned}
$$

The eigenvalues set the decay speeds, while the initial error in each direction sets its weight in the loss. This is why knowing the eigenvalues alone is not enough: we also need to know which directions matter for the target. Batch sampling adds new errors during SGD; the full-gradient calculation above isolates how existing errors decay.

</details>

<span id="when-do-these-learning-speeds-produce-a-power-law"></span>

At intrinsic time \\(T\\), directions with \\(\lambda\gg 1/T\\) have lost most of their initial error, while directions with \\(\lambda\lesssim1/T\\) still contribute. The threshold moves toward zero with training. How much weight remains in directions below it? If the cumulative weight below a small eigenvalue \\(x\\) is proportional to \\(x^q\\), the response left at time \\(T\\) scales as \\(T^{-q}\\). Many exponential decays can therefore add up to a power law.

For forcing, the weight of a slow direction is the energy the target places there. For the response to a single noise injection, the relevant spectral weight in our model is the squared eigenvalue. A direction that carries almost no initial signal can still carry error from a stochastic update.

Follow the 32 groups through intrinsic time, or select the eight-direction example to trace one direction over 20 updates.

<figure id="spectral-response-explorer" class="spectral-response research-interactive-figure" data-spectral-response data-src="./assets/data/spectral-response.json?v=20261202-eight-directions" data-lang="en">
  <img class="spectral-response__fallback" src="./assets/images/spectral-response-static.svg?v=20261202-spectral-views" alt="32 color-coded groups of spectral contributions add up to the single-injection memory response, with their remaining weights shown at T = 10." loading="lazy" decoding="async">
  <div class="spectral-response__interactive" hidden></div>
  <figcaption class="spectral-response__fallback-note">Diagonal theoretical example with \(W=I\), \(\lambda_j=j^{-0.8}\), \(\theta_j^\star=j^{-0.7}\), and 262,144 directions, in the small-step limit. Both responses are normalized to start at one; memory is the response to a single injection.</figcaption>
</figure>

The figure above builds each response by adding contributions across eigendirections. Figure 3 tests the paper’s prediction for how that response decays. For forcing and single-injection memory separately, the light staircase sums the weights of the slow directions with \\(\lambda_j\le 1/T\\). If this cumulative spectral weight falls as \\(T^{-q}\\) over the scaling window, the corresponding dark response curve should have the same power-law exponent \\(q\\).
{: #from-one-update-to-loss}

<figure id="rapid-target-explorer" class="rapid-target research-interactive-figure" data-rapid-target data-src="./assets/data/rapid-target-response.json?v=20261202-single-updates" data-lang="en">
  <div class="rapid-target__fallback">
    <img src="./assets/images/main-fig2-forcing.png" alt="Target-weighted forcing decaying faster than every inverse power.">
    <img src="./assets/images/main-fig2-memory.png" alt="The memory of a single noise injection following a three-quarter power-law tail.">
    <img src="./assets/images/main-fig2-loss.png" alt="Small-batch SGD risk crossing into the memory-controlled power-law tail.">
  </div>
  <div class="rapid-target__interactive" hidden></div>
  <figcaption><strong>Figure 3. Comparing each response with its cumulative spectral weight.</strong> Here \(\lambda_j=j^{-0.8}\) and \(\lvert\theta_j^\star\rvert^2\propto e^{-j}\). Little target energy lies in slow directions, so both the orange staircase and forcing fall faster than any inverse power. The middle panel weights each direction by \(\lambda_j^2\). Its blue staircase and single-injection response \(k(T)\) run nearly parallel with slope about \(-3/4\) in the scaling window. On the right, accumulated memory dominates late in training. Open circles show the mean loss over 20 SGD runs.</figcaption>
</figure>

If Figure 3 showed only the total loss, could we tell what produced its power-law tail? The signal the model has yet to learn (forcing) can decay as a power law. Noise left over from earlier SGD updates (accumulated memory) can give the same exponent. Even a precise fit to the total loss cannot distinguish the two mechanisms. We can tell that memory dominates the tail in Figure 3 because the figure also shows the two contributions separately.
{: .research-takeaway #loss-slope-takeaway}

Start two runs from the same checkpoint with the same fixed batch size. One keeps the learning rate constant and the other lowers it with 8-1-1 or WSD. In the small-step approximation, both runs have the same forcing at the same intrinsic time \\(T\\). Their loss curves therefore stay close as long as forcing dominates. Lowering the learning rate reduces \\(\\eta_t/B_t\\), so less new noise enters per unit of intrinsic time. If accumulated memory dominates, the loss in the run with learning-rate decay can fall below the constant-rate curve as older disturbances die away. The exponent fitted before the branch therefore cannot tell us whether the loss will follow its original power law under 8-1-1 or WSD.

A power law can also end. If there are only finitely many positive eigenvalues, even the slowest positive mode eventually decays exponentially. A spectrum that has scale structure only over a finite range can produce a power law over the corresponding window in time.

Our theorem makes the moving-threshold intuition precise. In the paper's large-width, long-time limit and under its spectral-window assumptions, each component has a power-law tail **if and only if** its own cumulative low-eigenvalue weight has the corresponding asymptotic form. This applies separately to learnable forcing and single-injection memory. Total loss also includes the accumulation of disturbances and their feedback.

<details markdown="1">
<summary>The two cumulative spectral weights and the precise quantities in the power-law criterion</summary>

In our random-feature model, we can write these cumulative weights explicitly for forcing and the response to a single noise injection. The fixed features are \\(\phi(x)=W^\top x\\), the noiseless target is \\(x^\top\theta^\star\\), and the input covariance is \\(\Lambda\\). Let \\(\widehat\lambda_j,\widehat u_j\\) be the eigenvalues and unit eigenvectors of \\(\Lambda^{1/2}WW^\top\Lambda^{1/2}\\). Starting from zero output weights, the two cumulative weights are

$$
\begin{aligned}
\nu_W^{\mathcal F}((0,x])
&=\sum_{0<\widehat\lambda_j\le x}
\left|\left\langle\widehat u_j,\Lambda^{1/2}\theta^\star\right\rangle\right|^2,\\
\nu_W^{\mathcal K}((0,x])
&=\sum_{0<\widehat\lambda_j\le x}\widehat\lambda_j^2.
\end{aligned}
$$

The first line adds up the target energy in these directions; the second adds up the weights of a single-injection memory response. When these totals follow power laws near small eigenvalues, denote their positive exponents by \\(q_{\mathcal F}\\) and \\(q_{\mathcal K}\\), respectively.

Our theory shows that, in the paper's large-width, long-time limit and under its spectral-window conditions, forcing and the single-injection memory response decay as power laws if and only if their respective cumulative spectral weights have the corresponding power-law forms. Schematically,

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

Here \\(F_{W,>0}\\) is the part of forcing above the loss floor, and \\(K_W\\) is the single-injection memory kernel under a constant schedule. Multiplying by \\(B/\eta^2\\) removes the noise-injection scale. For the single-injection memory response, \\(T\\) is the intrinsic time elapsed since injection.

The intuition is that cumulative weight varies as a power of the threshold, while training lowers that threshold to roughly \\(1/T\\). The same exponent then appears in the decay over time. For a finite model, this power law can hold over a long intermediate time window without continuing indefinitely.

</details>

<details id="spectral-examples-details" markdown="1">
<summary>More examples: when power laws hold and when they do not</summary>

These six constructions compare power laws, logarithmic corrections, periodic modulation, and exponential decay, showing how the spectrum and target shape learning curves.

<figure id="spectral-examples-explorer" class="spectral-examples rapid-target research-interactive-figure" data-spectral-examples data-src="./assets/data/spectral-examples.json?v=20261127-spectra" data-lang="en">
  <div class="spectral-examples__fallback">
    <table aria-label="Six spectral constructions and their decay behavior">
      <thead><tr><th scope="col">Construction</th><th scope="col">Behavior in the scaling window</th></tr></thead>
      <tbody>
        <tr><th scope="row">Power-law baseline</th><td>Loss follows approximately \(T^{-1/2}\).</td></tr>
        <tr><th scope="row">Sparse target</th><td>Irregular target coordinates retain the same \(T^{-1/2}\) loss decay.</td></tr>
        <tr><th scope="row">Stretched-exponential spectrum</th><td>Loss follows \(T^{-1}(\log T)^{-2}\), a power law with a logarithmic correction.</td></tr>
        <tr><th scope="row">Geometric spectrum</th><td>Loss has order \(T^{-7/4}\) with bounded log-periodic modulation.</td></tr>
        <tr><th scope="row">Rapidly decaying target</th><td>Forcing decays faster than any inverse power; SGD loss crosses to a \(T^{-3/4}\) memory tail.</td></tr>
        <tr><th scope="row">Gapped spectrum</th><td>Stable, zero-floor clean loss relaxes exponentially.</td></tr>
      </tbody>
    </table>
  </div>
  <div class="spectral-examples__interactive" hidden></div>
  <figcaption>Each response and its weighted-mass curve share a normalization; loss curves come from actual minibatch SGD, and the power-law behavior is shown within finite-width scaling windows.</figcaption>
</figure>

</details>

## Two quantities control learning progress and noise injection
{: #how-data-and-schedules-change-loss}

Return to plain SGD. Each update advances intrinsic time by \\(\eta_t\\) and injects variance at scale \\(\eta_t^2/B_t\\). Divide the second quantity by the first to get the noise injected per unit of learning progress:

$
T_t=\sum_{s<t}\eta_s,\qquad r_t=\frac{B_t}{\eta_t},
\qquad \frac{\eta_t^2/B_t}{\eta_t}=\frac{1}{r_t}.
$

At fixed batch size, a lower learning rate reduces noise per unit of intrinsic time. At fixed learning rate, a larger batch does the same. This connection underlies work on batch-size scaling and functional scaling laws. [Smith et al. (2018)](https://arxiv.org/abs/1711.00489) · [Li et al. (2025)](https://arxiv.org/abs/2509.19189)

What must match is the **whole ratio path** \\(r(T)\\). Two schedules can finish at the same batch size and learning rate yet leave different losses if they injected different amounts of noise earlier. Write \\(k(v)\\) for the response that remains an intrinsic time \\(v\\) after one injection. The accumulated effect has the form

$
\int_0^T \frac{\text{noise source at }u}{r(u)}\,k(T-u)\,\mathrm du.
$

Under the paper's stability and propagation conditions, this structure follows from the dynamics of the random-feature model. For an LLM it motivates an approximation whose accuracy we can measure.

<details markdown="1">
<summary>How the history integral enters the random-feature risk</summary>

$$
R(T)\asymp
F(T)+
\int_0^T
\frac{F(u)+\sigma^2}{r(u)}
\,k(T-u)\,\mathrm du.
$$

Here \\(R\\) is prediction risk, and \\(F\\) is the forcing term in the random-feature model, including the loss floor due to finite width; \\(\asymp\\) allows multiplicative constants.

For a past time \\(u\\), \\(F(u)+\sigma^2\\) represents the noise sources supplied by remaining prediction error and label noise in this scaling relation. Dividing by \\(r(u)\\) lets the schedule adjust the injection strength per unit of intrinsic time; multiplying by \\(k(T-u)\\) gives its contribution at the endpoint \\(T\\). Even without label noise, remaining prediction error still generates minibatch noise, so the integral does not vanish when \\(\sigma^2=0\\).

</details>

### How does the lifetime of a disturbance constrain the schedule?
{: #three-kinds-of-memory}

Suppose the response to one disturbance decays as \\(k(v)\asymp(1+v)^{-q_{\mathcal K}}\\). To see the significance of the exponent, imagine injecting noise at constant strength per unit of intrinsic time. How much of it is still present at \\(T\\)?

$$
\int_0^T k(v)\,\mathrm dv
\asymp
\begin{cases}
T^{1-q_{\mathcal K}}, & 0<q_{\mathcal K}<1 \quad(\mathrm{LM}),\\
\log T, & q_{\mathcal K}=1,\\
1, & q_{\mathcal K}>1 \quad(\mathrm{IM}).
\end{cases}
$$

For **long memory** (LM), the individual disturbances fade slowly enough that their cumulative effect keeps growing. For **integrable memory** (IM), their cumulative effect stays finite. The boundary \\(q_{\mathcal K}=1\\) gives logarithmic growth.

For some more slowly decaying spectra, the total weight of the memory response depends explicitly on the width of the representation. This gives the **finite-bulk** (FB) regimes, which require separate treatment. Comparing the decay of forcing, its integrability, and the decay of memory gives three LM regimes, three IM regimes, and two FB regimes: the paper's \\(3+3(+2)\\) map.

<figure class="phase-explorer research-interactive-figure" id="phase-explorer" data-phase-explorer data-map-source="./assets/images/phase-map-paper.svg" data-source="./assets/data/phase-explorer.json?v=20261126-paired" data-lang="en">
  <div class="phase-explorer__fallback">
    <img src="./assets/images/phase-explorer-static.svg" width="780" height="376" alt="Phase map and the LM1 example: loss is the sum of forcing and accumulated memory." loading="lazy">
  </div>
  <div class="phase-explorer__interactive" hidden></div>
  <figcaption><strong>Figure 4. How the response shapes loss.</strong> An idealized surrogate with matched amplitudes, noise level, and injection factor across regions. The loss view shows \(R=F+M\); the response views show \(F\) and the single-injection kernel \(k\), or their time integrals.</figcaption>
</figure>

Figure 4 organizes these behaviors by what a schedule encounters: how quickly the target error fades and how long an injected disturbance lasts. Different underlying spectra or targets can produce similar response exponents. The red band on the response map marks the effective coordinates fitted to LLM loss. Inferring a spectrum from those two coordinates alone would require additional information.

<details markdown="1">
<summary>From a power-law spectrum and target to the response exponents</summary>

To compare responses across different data and targets, now let the target coefficients decay as a power law too:

$$
\lambda_j=j^{-2\alpha},
\qquad
|\theta_j^\star|=j^{-\beta}.
$$

Here \\(\lambda_j\\) are ordered data-covariance eigenvalues and \\(\theta_j^\star\\) the corresponding target coefficients. Larger \\(\alpha\\) steepens the spectrum; larger \\(\beta\\) reduces target weight in slow directions.

In the LM/IM region with finite target energy, the cumulative spectral-weight criterion from the previous section gives the exponents of target-dependent forcing and the single-injection memory response:

$$
q_{\mathcal F}=\frac{2\alpha+2\beta-1}{2\alpha},
\qquad
q_{\mathcal K}=2-\frac{1}{2\alpha}.
$$

When the spectrum decays more slowly, with \\(0<\alpha<1/4\\), the single-injection memory weights \\(\lambda_j^2\\), summed over the many small-eigenvalue directions, still grow with model width. Width then affects the memory response itself, as well as when a power law ends. This is **finite bulk (FB)**: a width-independent positive decay exponent alone cannot describe it.

</details>

<details markdown="1">
<summary><strong>Model settings and the original phase diagrams</strong></summary>

All examples use \\(F(0)=k(0)=1\\), label-noise variance \\(\sigma^2=1\\), and the same injection factor \\((1+u)^{-2}\\):

$$
F(T)=(1+T)^{-q_{\mathcal F}},\qquad
R(T)=F(T)+\underbrace{\frac14\int_0^T k(T-u)\frac{R(u)+1}{(1+u)^2}\,\mathrm du}_{M(T)}.
$$

For LM, IM, and the boundary example, \\(k(v)=(1+v)^{-q_{\mathcal K}}\\); the FB examples use \\(k(v)=e^{-v/10^6}\\). The LM row holds \\(q_{\mathcal K}=0.65\\) fixed, and the IM row holds \\(q_{\mathcal K}=1.45\\) fixed. LM₁, the LLM point, and IM₁ share \\(q_{\mathcal F}=0.35\\); LM₃ and IM₃ share \\(q_{\mathcal F}=1.85\\). Finite-width loss floors and feature-distortion terms are omitted. The “LLM” point is an illustrative parameter choice, not a measured training curve.

The original phase diagrams show these regions in response exponents and in spectrum and target parameters.

<figure class="research-figure--phases" style="display:block;">
  <div style="display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:clamp(12px,2vw,24px);align-items:center;width:100%;max-width:680px;margin:0 auto 1rem;">
    <img src="./assets/images/main-fig1-response-map.png" alt="Long-memory, integrable-memory, and finite-bulk regimes in forcing–memory response coordinates." style="display:block;width:100%;height:auto;margin:0;">
    <img src="./assets/images/main-fig3-plrf-map.png" alt="The corresponding propagation regimes in the spectrum and target parameters of a power-law random-feature model." style="display:block;width:100%;height:auto;margin:0;">
  </div>
  <figcaption><strong>Memory regimes in two coordinate systems.</strong> Left: response exponents. Right: spectrum and target parameters, with FB shown separately. The red band marks LLM fits near the LM/IM boundary, \(q_{\mathcal K}=1\).</figcaption>
</figure>

Start with the solid horizontal line in the left panel: it separates LM from IM at \\(q_{\mathcal K}=1\\), matching the two behaviors of the integral above. In the right panel, this boundary corresponds to a spectral decay rate of \\(\alpha=1/2\\); FB occupies the separate region \\(\alpha<1/4\\).

The finer regions compare how quickly target-dependent forcing and the single-injection response decay, and whether the former has a finite time integral. In the left panel, the diagonal dashed line marks \\(q_{\mathcal F}=q_{\mathcal K}\\), and the vertical dashed line marks \\(q_{\mathcal F}=1\\).

</details>

### Annealing reduces new noise while earlier noise persists
{: #how-training-schedules-transform-the-response}

If \\(r(T)\\) grows more rapidly late in training, the model injects less new noise. But a disturbance introduced early still has to decay according to \\(k(T)\\). In the paper's power-law window, under the stated stability and propagation assumptions, the extra risk due to label noise relative to clean-label SGD under the **same** schedule cannot decay with an exponent larger than \\(q_{\mathcal K}\\). This bound is the **memory ceiling**.

A schedule can preserve the decay exponent of clean-label SGD if the extra risk decays at least as fast as the clean excess risk. A slower positive-power tail in the extra risk changes the observed exponent. If that extra risk fails to decay as a positive power, the original decay law breaks down. Clean-label SGD still contains minibatch noise, so its decay exponent generally differs from the forcing exponent.

<figure class="schedule-explorer research-interactive-figure" id="schedule-explorer" data-schedule-explorer data-map-source="./assets/images/schedule-map-paper.svg" data-lang="en">
  <div class="schedule-explorer__fallback"><img src="./assets/images/main-fig4-schedule-map.png" alt="Phase diagram showing when a schedule preserves, changes, or destroys the power law of clean-label SGD." style="display:block;width:min(100%,570px);height:auto;margin-inline:auto;"></div>
  <div class="schedule-explorer__interactive" hidden></div>
  <figcaption><strong>Preserve, change, or destroy.</strong> Select a region or boundary for an example, or adjust the sliders. The loss curves are asymptotic illustrations.</figcaption>
</figure>

At a fixed batch size and token budget, a more aggressive learning-rate decay also leaves less intrinsic time. The model may then make less progress on the signal, and earlier disturbances have less time to fade. Choosing a schedule means accounting for both effects.

<details markdown="1">
<summary>What is plotted</summary>

The three curves show clean excess loss \\(E_0=R_0-R_{\mathrm{app}}\\), the noisy–clean gap \\(\Delta R=R_\sigma-R_0\\), and their sum \\(E_\sigma=E_0+\Delta R\\). Clean-label SGD includes sampling effects: \\(E_0\\) is not the forcing term, and \\(\Delta R\\) is not all of memory.

The right panel uses normalized tail examples, with \\(T\geq1\\) and fixed \\(a=0.35\\):

$$
E_0(T)=T^{-q_0},
\qquad
\Delta R(T)=
\begin{cases}
aT^{-q_{\mathcal K}}\!\left[1+q_{\mathcal K}\displaystyle\int_1^T u^{-\vartheta}\,\mathrm du\right], & \mathrm{LM},\\[6pt]
\dfrac a2\left(T^{-\vartheta}+T^{-q_{\mathcal K}}\right), & \mathrm{IM}.
\end{cases}
$$

These examples illustrate the asymptotic exponents, rather than a full SGD trajectory. On stable decaying branches,

$$
q_{\mathcal N}=\min\!\left\{q_{\mathcal K},\;\vartheta+\min\{q_{\mathcal K},1\}-1\right\},
\qquad q_{\mathrm{total}}=\min\{q_0,q_{\mathcal N}\}.
$$

The LM example includes the logarithmic factor at \\(\vartheta=1\\). The presets use \\(q_{\mathcal K}=0.65\\) and \\(1.45\\), away from the separate boundary \\(q_{\mathcal K}=1\\). At \\(q_{\mathcal N}=q_0\\), the power exponent is retained but the leading coefficient or slowly varying factor may change. The red edge has no positive-power gap decay; gray points fall outside uniform stability, so no loss curves are shown there. Holding \\(q_0\\) fixed is a conditional comparison: changing a real schedule can also change its clean exponent.

</details>

## Back to the language model: change the schedule to test the prediction
{: #from-theory-to-llm-pretraining}

We can now return to the checkpoint in the opening animation. If the response model captures something useful about real training, it should survive two interventions. First, keep the ratio path fixed and implement it in two different ways. Then change the path itself and see whether the response fitted on the old path predicts the new loss.

### Can two implementations follow the same path?
{: #two-implementations-of-the-same-ratio-path}

We trained a 300M nanoGPT with plain SGD on 6.5B OpenWebText tokens. All runs share the first 80% of training and branch from the same checkpoint. In one run of each pair, batch size stays fixed while the learning rate changes. In the other, the learning rate stays fixed while batch size changes. Over groups of updates, both runs process the same amount of data, advance intrinsic time by the same amount, and match \\(B/\eta\\).

WSD and 8-1-1 give two distinct ratio paths. Over the final 20% of training, WSD reduces the learning rate gradually. The 8-1-1 schedule spends the last two tenths of training at two successively lower rates. Each path has a fixed-batch run and a fixed-learning-rate run.

<figure id="paired-ratio-paths" class="loss-figure">
  <div class="loss-figure__ylabel">Validation loss</div>
  <div class="loss-figure__panels">
    <div>
      <img src="./assets/images/figure5-step.svg" alt="On the step axis, the paired runs separate after the shared checkpoint." width="376" height="222" loading="lazy" decoding="async">
      <div class="loss-figure__xlabel">Optimizer step</div>
    </div>
    <div>
      <img src="./assets/images/figure5-intrinsic.svg" alt="In intrinsic time, the two implementations nearly coincide within each schedule." width="376" height="222" loading="lazy" decoding="async">
      <div class="loss-figure__xlabel">Intrinsic time <i>T</i></div>
    </div>
  </div>
  <div class="loss-figure__legend loss-figure__legend--paired">
    <span style="--swatch: var(--wsd-lr)">WSD · LR schedule, fixed batch size</span>
    <span style="--swatch: var(--wsd-batch)">WSD · Batch size schedule, fixed learning rate</span>
    <span style="--swatch: var(--eight-lr)">8-1-1 · LR schedule, fixed batch size</span>
    <span style="--swatch: var(--eight-batch)">8-1-1 · Batch size schedule, fixed learning rate</span>
  </div>
  <figcaption><strong>Figure 5. One ratio path, two implementations.</strong> Compare the two blue WSD curves with each other, then the two orange 8-1-1 curves with each other. The vertical dotted line marks the shared checkpoint.</figcaption>
</figure>

Plotted against optimizer step, the two implementations of each path separate. In intrinsic time, they nearly coincide. The difference between WSD and 8-1-1 remains visible: in these runs, changing the path has a much larger effect on loss than changing which control implements it.

### When the path changes, can the same parameters predict the loss?
{: #fit-one-schedule-and-predict-another}

For the second test we follow [Li et al. (2025)](https://arxiv.org/abs/2509.19189): fit one schedule and predict another. We make the noise injection depend directly on the joint ratio \\(r(T)\\), so the same formula can describe runs that change batch size at a fixed learning rate.

The surrogate has three parts: a loss floor, a declining baseline, and the surviving effects of past noise injections. Write the prediction as

$
\widehat L(T)=L_\infty+f(T)
+\int_0^T\frac{J(u)}{r(u)}\,k(T-u)\,\mathrm du,
$

where

$
\begin{aligned}
 f(T)&=A_{\mathcal F}(1+T)^{-q_{\mathcal F}},\\
 J(u)&=A_0+A_1(1+u)^{-q_{\mathcal F}},\\
 k(v)&=(1+c_{\mathcal K}v)^{-q_{\mathcal K}}.
\end{aligned}
$

The baseline \\(f\\) falls as intrinsic time advances. The noise source \\(J\\) has a constant part and a part that weakens during training, while \\(k\\) describes the lasting effect of one injection. The offsets by one keep these functions finite at time zero. All seven parameters are effective quantities fitted to loss over a finite window. The baseline is inferred from that fit, and the noise-source amplitudes can differ from the baseline amplitude.

For the paper's main 300M test, we fix \\(q_{\mathcal K}=1\\) and fit the other six parameters to the raw fixed-batch 8-1-1 validation losses. We freeze the fit and supply the known WSD path. The model never sees WSD loss after the checkpoint when fitting.

<figure id="held-out-wsd-prediction" class="loss-figure loss-figure--transfer">
  <div class="loss-figure__panels">
    <div>
      <div class="loss-figure__title">8-1-1 fit</div>
      <div class="loss-figure__ylabel">Validation loss</div>
      <img src="./assets/images/figure6-fit.svg" alt="Measured 8-1-1 loss and its fitted surrogate track both learning-rate drops." width="248" height="168" loading="lazy" decoding="async">
      <div class="loss-figure__xlabel">Intrinsic time <i>T</i></div>
      <div class="loss-figure__legend">
        <span style="--swatch: var(--fit-observed)">Measured loss</span>
        <span class="model" style="--swatch: var(--fit-model)">Fitted surrogate</span>
      </div>
    </div>
    <div>
      <div class="loss-figure__title">WSD prediction</div>
      <div class="loss-figure__ylabel">Validation loss</div>
      <img src="./assets/images/figure6-wsd.svg" alt="The frozen prediction follows the gradual decline in measured WSD loss." width="248" height="168" loading="lazy" decoding="async">
      <div class="loss-figure__xlabel">Intrinsic time <i>T</i></div>
      <div class="loss-figure__legend">
        <span style="--swatch: var(--wsd-observed)">Measured loss</span>
        <span class="model" style="--swatch: var(--wsd-model)">Frozen prediction</span>
      </div>
    </div>
    <div>
      <div class="loss-figure__title">Exponent sensitivity</div>
      <div class="loss-figure__ylabel">Relative error · log scale</div>
      <img src="./assets/images/figure6-profile.svg" alt="The three normalized error curves attain their minima near a memory exponent of one." width="248" height="168" loading="lazy" decoding="async">
      <div class="loss-figure__xlabel">Memory exponent <i>q</i><sub>𝒦</sub></div>
      <div class="loss-figure__legend">
        <span style="--swatch: var(--fit-model)">8-1-1 fit</span>
        <span style="--swatch: var(--wsd-batch)">WSD · batch size schedule</span>
        <span style="--swatch: var(--wsd-lr)">WSD · LR schedule</span>
      </div>
    </div>
  </div>
  <figcaption><strong>Figure 6. Fitting, prediction, and sensitivity to the memory exponent.</strong> The first two panels compare measured loss with the 8-1-1 fit and the frozen WSD prediction. In the third panel, each candidate exponent is held fixed while the other parameters are refitted on 8-1-1 alone. Orange shows the 8-1-1 fit error. The two blues show tail prediction error for the two WSD runs. Each curve is divided by its own minimum over the scan.</figcaption>
</figure>

The 8-1-1 fit has an RMSE of \\(1.31\times10^{-3}\\) nats/token. On the **held-out fixed-batch WSD tail**, the prediction RMSE is \\(1.58\times10^{-3}\\) nats/token. The second number answers the checkpoint question: it measures what happens when we change the training schedule and make a prediction with the original parameters.

This result supports the forcing–memory description as a predictive model in these runs. It leaves open what spectrum a trained LLM has and how its learned representation evolves during pretraining.
{: .research-takeaway #prediction-takeaway}

The opening animation shows a complementary fit that also estimates \\(q_{\mathcal K}\\) on the 8-1-1 trajectory. The RMSE values above come from the fixed-exponent test in Figure 6.

<details markdown="1">
<summary>Explore how the surrogate parameters and schedules change a 124M trajectory</summary>

<figure class="surrogate-parameters research-interactive-figure" id="surrogate-parameter-explorer" data-surrogate-parameters data-lang="en" data-src="./assets/data/surrogate-parameters.json?v=h3-a0-zero">
  <div class="surrogate-parameters__mount"></div>
  <figcaption><strong>How parameters and LR schedules shape the surrogate.</strong> Defaults come from the 6.5B-token 8-1-1 trajectory in our 124M OpenWebText multi-checkpoint SGD experiment, with \(A_0\) fixed to zero. Its fit error is nearly unchanged from the seven-parameter free fit: a constant source is not needed to fit this trajectory well. The curves evaluate these parameters under ideal schedules. Switch between total loss, forcing (including the floor), and accumulated memory; the lower panel shows LR at the same step. Batch size is 16, and base LR starts at 0.1. The plot starts at step 1,000 but retains memory from step 0. In a single-schedule view, a dotted reference shows the initial fit when it differs from the selected curve. Slider marks indicate initial values.</figcaption>
</figure>

</details>

## Why is the fitted memory exponent so close to one?
{: #why-does-the-memory-exponent-keep-landing-near-one}

What happens when we let the data select \\(q_{\mathcal K}\\)? Fitting all seven parameters using only 8-1-1 gives these estimates:

| Dataset and setting | \\(q_{\mathcal K}\\) | \\(q_{\mathcal F}\\) |
|---|---:|---:|
| OpenWebText, 124M, 2.5B tokens | 1.017 | 0.374 |
| FineWeb sample-10BT subset, 124M, 2.5B tokens | 0.952 | 0.405 |
| peS2o V2 s2orc full text, 124M, 2.5B tokens | 0.995 | 0.365 |
| OpenWebText, 300M, 6.5B tokens | 0.989 | 0.291 |

All four fitted memory exponents fall close to one, the boundary between long and integrable memory. At that boundary, the response to a single injection decays inversely with the elapsed intrinsic time and equal-strength injections accumulate logarithmically. The fitted values locate a response over the observed training window. They cannot uniquely determine a true asymptotic LLM memory exponent, data spectrum, or target structure.

The clustering might reflect shared properties of text or of the learning dynamics. Finite observation windows, compensation among fitted parameters, and the form of the surrogate are also plausible explanations. Single-seed runs and retrospective fits cannot distinguish them. Longer observation windows, multiple seeds, and experiments that directly perturb training and track its later response would help.

Optimizer choice is another boundary. In our hybrid Muon experiments, short-run calibration favored \\(\sum_{s<t}\eta_s^2\\) as the clock and \\(B_t/\eta_t^2\\) as the ratio. Those are empirical coordinates for those runs. The SGD derivation above gives \\(\sum_{s<t}\eta_s\\) and \\(B_t/\eta_t\\) for plain SGD.

<details markdown="1">
<summary>Explore sensitivity of the 124M 8-1-1 fits to the memory exponent</summary>

The interactive scan below shows how the fixed exponent affects the **8-1-1 fit** across three 124M datasets. To see how it affects transfer to another schedule, compare the two blue WSD error curves for the 300M model in [Figure 6](#held-out-wsd-prediction). In both scans the other six parameters are refitted using 8-1-1 alone.

<figure class="qk-profile research-interactive-figure" id="qk-profile-explorer" data-qk-profile data-lang="en" data-src="./assets/data/qk-profiles-124m.json?v=near-one-005">
  <div class="qk-profile__mount"></div>
  <figcaption><strong>Sensitivity of the 8-1-1 fit to the memory exponent.</strong> Each orange curve shows the mean Huber loss on log validation-CE residuals in the 8-1-1 tail, including the checkpoint, divided by its own minimum over the tested exponents.</figcaption>
</figure>

The 8-1-1 tail-error minima occur at \\(q_{\mathcal K}=1.020,\,0.935,\,0.985\\) for OpenWebText, FineWeb, and peS2o, respectively. All three lie close to one.

<details markdown="1">
<summary><strong>Fitting objective, tail errors, and scan minima</strong></summary>

The scan fixes \\(q_{\mathcal K}\\) on a grid from 0.4 to 1.6, with spacing 0.005 from 0.85 to 1.15 and 0.025 elsewhere. At each value, we minimize Huber loss on log validation-CE residuals over the original 8-1-1 fitting window, using a Huber threshold of \\(10^{-3}\\) and equal weight for each recorded evaluation.

The plot evaluates the 8-1-1 tail after the checkpoint, including the checkpoint itself. Because this is only part of the fitting window, the minimum of the orange curve can differ from the minimum of the full fitting objective. For OpenWebText, FineWeb, and peS2o respectively, the full-window grid minima are \\(1.015,\,0.950,\,0.995\\); the orange tail-error minima are \\(1.020,\,0.935,\,0.985\\).

Each plotted error curve is divided by its own minimum over the tested grid, so the figure compares sensitivity to the exponent rather than absolute error across datasets.

The earlier table retains the original seven-parameter free fits. The three original 124M fits selected the smallest log-residual sum of squares among Huber-optimized starts; the new fixed-exponent scan selects starts by Huber cost. Its grid minima are therefore reported separately. These are finite-window surrogate comparisons, not independent measurements of a physical kernel exponent.

</details>

</details>

<details markdown="1">
<summary>Token frequencies in the three training corpora</summary>

Token frequencies provide one way to compare these corpora. Their rank distributions alone cannot identify the memory exponent of the trained model.

<figure class="corpus-zipf research-interactive-figure" id="corpus-zipf-explorer" data-corpus-zipf data-lang="en" data-src="./assets/data/corpus-zipf.json">
  <div class="corpus-zipf__mount"></div>
  <figcaption><strong>Token frequency versus rank on log–log axes:</strong> exact GPT-2 counts from each frozen 2.5B-token training corpus, including end-of-text markers. The dashed line is a normalized 1/r reference, not a fitted curve.</figcaption>
</figure>

<details markdown="1">
<summary><strong>Token counts and the Zipf reference</strong></summary>

We count all 2,500,000,256 token positions in each frozen OpenWebText, FineWeb sample-10BT, and peS2o V2 s2orc training corpus. Frequency is count divided by this total, including end-of-text tokens; ranks sort counts from largest to smallest. Unobserved token types are omitted from the logarithmic plot.

The reference is \\(p(r)=1/(H_V r)\\), where \\(H_V=\sum_{j=1}^{V}1/j\\) and the GPT-2 vocabulary size is \\(V=50{,}257\\). The [count data and source hashes](./assets/data/corpus-zipf.json) preserve the corpus identities. This comparison does not determine the memory exponent \\(q_{\mathcal K}\\).

</details>

</details>

<details id="image-classification-and-pixel-spectrum" markdown="1">
<summary>Image classification: compare a fitted loss response with the raw-pixel spectrum</summary>

We also examine the ImageNet-32 experiment reported in the paper. A ResNet-18 with GroupNorm is trained from scratch using plain SGD. Fitting the seven-parameter surrogate only to its 8-1-1 validation losses gives \\(q_{\mathcal F}\approx0.533\\) and \\(q_{\mathcal K}\approx1.440\\), placing the fitted response in \\(\mathrm{IM}_1\\). Its memory decays faster in the surrogate than in the near-one LLM fits. The same fitted parameters are then used to predict WSD without refitting.

We compare this fitted memory exponent with the raw-pixel covariance spectrum of the same dataset. For 16,000 class-balanced training images, the eigenvalues approximately follow \\(\lambda_j\propto j^{-p}\\) over ranks 16–256, with \\(p\approx1.318\\). In the earlier spectral model, the kernel's squared-eigenvalue weights translate this slope to

$$
q_{\mathcal K}^{\mathrm{spec}}=2-\frac{1}{p}\approx1.241.
$$

<figure class="imagenet-evidence research-interactive-figure" id="imagenet-evidence-explorer" data-imagenet-evidence data-lang="en" data-src="./assets/data/imagenet-evidence.json">
  <div class="imagenet-evidence__mount"></div>
  <figcaption><strong>ImageNet-32: the paper's loss fit and the input spectrum.</strong> Left: measured validation cross-entropy and the 8-1-1 surrogate fit, initially showing epochs 35–50. Right: the centered raw-pixel covariance spectrum, normalized by its largest eigenvalue; the highlighted ranks determine the fitted spectral slope.</figcaption>
</figure>

Both estimates lie above one, on the integrable-memory side of the theoretical boundary. The spectrum-based value \\(1.241\\) is lower than the fitted \\(1.440\\). This is a comparison between input statistics and a fitted network response; the raw-pixel covariance does not directly measure the trained ResNet's effective memory kernel.

<details markdown="1">
<summary><strong>Image-classification setup and the paper's fitting protocol</strong></summary>

**Training and measurements.** The model is a ResNet-18 with a CIFAR-style stem and GroupNorm, trained from random initialization on 1,281,167 ImageNet-32 images in 1,000 classes. Batch size is 128; SGD uses no momentum or weight decay. Training lasts 50 epochs, with learning rate 0.01 for the first 40, \\(0.01/\sqrt{10}\\) for the next five, and 0.001 for the final five. Each plotted measurement is mean cross-entropy on the same class-balanced probe of 5,000 validation images, five per class. WSD shares the 40-epoch prefix and decreases learning rate linearly from 0.01 to 0.001 over the last ten epochs.

**Loss fitting.** We use the accepted fit shown in the paper. Of the 10,000 recorded 8-1-1 measurements, the fit excludes the earliest 1,000, selects 3,193 equally spaced ranks from the remaining shared prefix, and retains all 2,277 post-fork points: 5,470 fitting observations in total. The window begins at update 52,688, about epoch 5.264. No smoothing is applied. The objective is Huber loss on log-CE residuals, with threshold \\(10^{-3}\\) and equal weight per selected observation. The surrogate retains the complete recorded learning-rate and batch-size history from step zero. The full-training view includes observations before the fitting window; the default view matches the paper's 35–50 epoch display interval.

The fitted exponents are \\(q_{\mathcal F}=0.532638\\) and \\(q_{\mathcal K}=1.439739\\). RMSE is 0.02668 nats per image on the selected fitting points and 0.006519 on the post-fork 8-1-1 tail. Freezing all parameters gives a WSD post-fork prediction RMSE of 0.02033; those WSD outcomes do not enter the fit.

**Pixel covariance.** We use 16,000 class-balanced training images, divide original RGB values by 255, flatten each image into 3,072 coordinates, and center each coordinate before computing covariance with normalization \\(1/N\\). No augmentation is applied for this spectrum. Ordinary least squares of log eigenvalue against log rank over the preset range 16–256 gives \\(p=1.318016\\) and \\(R^2=0.99954\\). The alternative preset ranges 8–128 and 32–512 give \\(p=1.285156\\) and \\(1.364180\\), respectively. The conversion \\(2-1/p\\) uses the spectral model's squared-eigenvalue kernel. The [plotted data and source hashes](./assets/data/imagenet-evidence.json) identify the paper's accepted fit, the selected calibration points, and the spectrum calculation.

</details>

</details>

## From explaining a curve to testing a prediction
{: #from-explanation-to-prediction}

A power law gives a compact description of a learning curve. To work out what happens after a change in training, we also need to understand where the remaining error comes from.

In a model we can solve, the spectral weights of slow directions tell us when signal decay and noise memory have power-law tails. Intrinsic time and the ratio path then describe how training advances and how much noise it injects along the way. The point of bringing this description to an LLM is to test a prediction we could have made before seeing the outcome.

That gives a limited but concrete answer to the opening question. In the LLM runs we tested, loss under one schedule was enough to fit a response model and predict the continuation under another. How far that carries across models and optimizers remains open.

Ultimately, we want a theory of learning curves to help decide what to change next in training and to predict the consequences. Understanding when a power law emerges is a starting point for that work.

## Paper, code, and further reading
{: #further-reading}

This article is based on *From Spectra to Joint Schedules in LLM Pre-training: 3+3(+2) Scaling-Law Regimes* by Yichen Wang, Fanghui Liu, and Yudong Chen. [Paper](https://arxiv.org/abs/2609.40148) · [Code and experiments](https://github.com/yichenblue/spectra-to-schedules-in-pretraining) · [Chinese article](./zh.html)

1. Paquette et al. (2024). *4+3 Phases of Compute-Optimal Neural Scaling Laws*. A solvable spectral model and its compute-optimal regimes. [Paper](https://proceedings.neurips.cc/paper_files/paper/2024/hash/1dccfc3ee01871d05e33457c61037d59-Abstract-Conference.html)
2. Hu et al. (2024). *MiniCPM*. WSD and the loss response during learning-rate decay. [Paper](https://arxiv.org/abs/2404.06395)
3. Smith et al. (2018). *Don't Decay the Learning Rate, Increase the Batch Size*. [Paper](https://arxiv.org/abs/1711.00489)
4. Li et al. (2025). *Functional Scaling Laws in Kernel Regression: Loss Dynamics and Learning Rate Schedules*. [Paper](https://arxiv.org/abs/2509.19189)

For the empirical background on scaling with model size, data, and compute, see [Kaplan et al. (2020)](https://arxiv.org/abs/2001.08361) and [Hoffmann et al. (2022)](https://arxiv.org/abs/2203.15556).
