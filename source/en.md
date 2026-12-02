---
layout: single
title: "When Do Learning Curves Follow Power Laws?"
date: 2026-09-28
permalink: /posts/power-laws/
redirect_from:
  - /posts/when-do-learning-curves-follow-power-laws/
  - /posts/power-laws-have-a-clock/
excerpt: "The origins of power-law learning curves, how training schedules reshape them, and a response model that predicts LLM loss across schedules."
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
  main_minutes: 27
  optional_minutes: 18
  sections:
    - title: "1. Where power-law decay comes from"
      id: where-power-law-decay-comes-from
      subsections:
        - title: How SGD noise affects later loss
          id: why-sgd-has-memory
        - title: How curvature sets error-decay rates
          id: different-directions-learn-at-different-speeds
        - title: How exponential decays add up to a power law
          id: when-do-these-learning-speeds-produce-a-power-law
    - title: "2. How data and training schedules change loss"
      id: how-data-and-schedules-change-loss
      subsections:
        - title: How noise effects decay and accumulate
          id: three-kinds-of-memory
        - title: How learning rate and batch size change loss
          id: how-training-schedules-transform-the-response
    - title: "3. Tests in language and image models"
      id: from-theory-to-llm-pretraining
      subsections:
        - title: Lowering learning rate versus increasing batch size
          id: two-implementations-of-the-same-ratio-path
        - title: Fit 8-1-1, predict WSD
          id: fit-one-schedule-and-predict-another
        - title: The fitted memory exponent is near one
          id: why-does-the-memory-exponent-keep-landing-near-one
        - title: "Image classification: loss fit and pixel spectrum"
          id: image-classification-and-pixel-spectrum
    - title: Further reading
      id: further-reading
toc: true
toc_sticky: true
classes: wide
header:
  teaser: /images/power-laws-have-a-clock/main-fig2-loss.png
---

[Paper (arXiv)](https://arxiv.org/abs/2609.40148) · [Code (GitHub)](https://github.com/yichenblue/spectra-to-schedules-in-pretraining) · [中文版](./zh.html)
{: .research-links}

We show a sufficient and necessary condition of scaling laws (partially), point out that the scaling laws can be controlled by the intrinsic time and the ratio between the batch size and learning rate, and validate a successful prediction on 300M nano-GPT training. It can be a good example of how a simple model sparks LLM pre-training.
{: .research-lead}

We trained a 300M-parameter nanoGPT on OpenWebText with plain SGD. For the first 5.2B tokens (80% of the budget), we kept the learning rate at 0.005 and the batch size at 16 sequences per update. The gray line shows the end of this shared run. From that checkpoint we trained four branches on the same remaining 1.3B tokens, in the same order, and measured loss on the same 1,024 validation sequences.
{: #training-clock-setup}

**What do the four curves represent?** Both schedules share the constant-rate first 80%. The 8-1-1 schedule drops the learning rate at 80% and again at 90% of the token budget. WSD (warmup–stable–decay) uses a gradual exponential decay over the final fifth, implemented in discrete steps here. For each schedule we also trained a branch that kept the learning rate fixed and increased the batch size instead.

| Schedule | LR branch · solid line | Batch branch · short dashes |
|---|---|---|
| 8-1-1 · orange | Fix batch at 16 and lower LR in two stages | Fix LR at 0.005 and raise batch to match the two stages |
| WSD · blue | Fix batch at 16 and lower LR gradually | Fix LR at 0.005 and raise batch gradually to match |

We matched the ratio of batch size to learning rate, \\(r=B/\\eta\\), within each pair. If the LR branch divides its learning rate by \\(g\\), the Batch branch multiplies its batch size by the same \\(g\\). For example, when the LR branch drops to 0.0005, it takes ten updates of 16 sequences. The paired batch branch takes one update of 160 sequences at 0.005. Both process the same 160 sequences, both have \\(B/\\eta=32{,}000\\), and both advance the cumulative learning rate (intrinsic time) by 0.005. The branches therefore reach the same data at different update counts on the **Step** axis. Switch to **Intrinsic time** to compare the same validation losses at equal \\(T_t=\\sum_{s<t}\\eta_s\\).

<figure id="training-clock-animation" class="research-interactive-figure">
  <div data-training-clock data-clock-src="./assets/data/training-clock.json" data-lang="en">
    <img class="training-clock__fallback" src="./assets/images/training-clock-static.svg" alt="The paired WSD and 8-1-1 validation trajectories in intrinsic time; select a stage to compare clocks, fits, and frozen predictions." width="800" height="460" loading="eager" fetchpriority="high" decoding="async">
  </div>
  <figcaption>In intrinsic time the two measured curves of each color nearly coincide. The blue and orange pairs remain distinct. The long dashes answer a second question. We fit the reparameterized FSL surrogate to the orange fixed-batch 8-1-1 run, freeze all seven parameters, and supply the WSD schedule. The blue long-dashed curve shows its prediction for WSD, whose branch losses were held out. This follows the fit-then-transfer test of <a href="https://arxiv.org/html/2509.19189v4#S6.SS2">Li et al. (2025)</a>.</figcaption>
</figure>

Scaling laws describe how language-model loss changes with model size, training data, and compute. In many experiments, these relationships are well approximated by power laws. They help us estimate the gains from scaling up and choose a model size and token budget within a fixed compute budget.

A compute-optimal frontier selects the lowest loss attainable across model sizes at each compute budget. To understand when this frontier follows a power law—and when it does not—we first need to understand the individual training curves that make it up: with model and data fixed, when does loss decay as a power law, and how does the training schedule change it?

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

We ask when loss follows a power law, why power laws arise ([Liu and Gore (2026)](https://arxiv.org/abs/2606.25008)), and how data and task structure interact with the training schedule to determine the exponent ([Maloney et al. (2022)](https://arxiv.org/abs/2210.16859)). To answer these questions, we start with the updates of stochastic gradient descent (SGD).

## 1. Where power-law decay comes from
{: #where-power-law-decay-comes-from}

### How SGD noise affects later loss
{: #why-sgd-has-memory}

SGD estimates gradients with minibatches. Compared with full-gradient updates, sampling error randomly perturbs the parameters. Later updates continue from those changed parameters, so a perturbation can affect loss for many steps.

For a model \\(f_\theta\\) with training objective \\(\mathcal L\\), let \\(\eta_t\\) be the learning rate, \\(B_t\\) the batch size, and \\(\xi_t\\) the minibatch-gradient error. With fresh i.i.d. examples, SGD takes the form

$$
\theta_{t+1}
=\theta_t-\eta_t\nabla\mathcal L(\theta_t)-\eta_t\xi_t,
\qquad
\mathbb E_t[\xi_t]=0,
\qquad
\operatorname{Cov}_t(\xi_t)=\frac{\Sigma(\theta_t)}{B_t}.
$$

Here expectations are conditional on the training history, and \\(\Sigma\\) is the single-example gradient covariance. The parameter perturbation \\(-\eta_t\xi_t\\) therefore has variance scale \\(\eta_t^2/B_t\\): a smaller learning rate or a larger batch reduces its size. What matters for a later loss is how subsequent updates propagate that perturbation.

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

In our Gaussian random feature model, the features are fixed, the output weights are trainable, and the loss is squared error. SGD's expected squared prediction error relative to the noise-free target, \\(R_t\\), obeys the exact recurrence

$$
R_t=F_t+\sum_{s<t}K_{t,s}\bigl(R_s+\sigma^2\bigr).
$$

\\(F_t\\) describes how the initial error propagates, while the history sum describes the accumulated effects of training noise. The remaining prediction error \\(R_s\\) at step \\(s\\) and the label-noise variance \\(\sigma^2\\) both contribute to the noise, and \\(K_{t,s}\\) describes its effect on loss at step \\(t\\).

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

These decompositions identify the effects that contribute to loss, but do not yet explain how they decay over time. To understand where power laws come from, we need to look at how quickly error fades in each direction.

### How curvature sets error-decay rates
{: #different-directions-learn-at-different-speeds}

Continue with the model \\(f_a(x)=a^\top\phi(x)\\), with fixed features \\(\phi\\) and trainable weights \\(a\\). We can explicitly calculate how quickly errors fade in each direction, as in the compute-optimal scaling analysis of [Paquette et al. (2024)](https://proceedings.neurips.cc/paper_files/paper/2024/hash/1dccfc3ee01871d05e33457c61037d59-Abstract-Conference.html).

These differences in speed are visible in the loss landscape: its curvature can vary across Hessian eigenvector directions. The left panel below sketches a quadratic loss, with a steep blue direction and a flatter orange direction.

<figure id="fast-slow-landscape" class="research-interactive-figure curvature-landscape" data-curvature-landscape data-lang="en">
  <a class="curvature-landscape__fallback" href="./assets/images/fast-slow-landscape.png" aria-label="Enlarge the landscape illustration of fast and slow directions">
    <img src="./assets/images/fast-slow-landscape.png" alt="Left: a steep blue cross-section and a flatter orange cross-section of the same quadratic loss landscape. Right: the two directions at the same scale, starting from the same parameter error and taking four full-gradient updates at the same learning rate. The error shrinks much more in the blue direction than in the orange direction." width="2271" height="1091" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;">
  </a>
  <div class="curvature-landscape__interactive" hidden></div>
  <figcaption><strong>The same step size removes a larger fraction of error in the steeper direction.</strong> <span class="curvature-landscape__interactive-note">Thick colored paths show completed updates; open circles mark the starting points.</span></figcaption>
</figure>

The right panel places both cross-sections on the same axes: parameter error horizontally and the direction's contribution to loss vertically. Both start with the same parameter error and use the same learning rate. Advance the updates to see the blue direction approach the minimum much faster than the orange direction.

To see why, write the parameter error in direction \\(j\\) as \\(\rho_j\\) and its Hessian eigenvalue as \\(\lambda_j\\). Its loss contribution is \\(\frac12\lambda_j\rho_j^2\\), and its gradient component is \\(\lambda_j\rho_j\\). For the same parameter error, a larger positive eigenvalue means a steeper landscape and a larger gradient. At the same sufficiently small learning rate, each update therefore removes a larger fraction of the error. We call directions where errors fade quickly “fast directions,” and those where errors fade slowly “slow directions.”

Let \\(\rho_{j,t}\\) denote the parameter error in this direction at step \\(t\\). Repeated full-gradient updates give, under the small-step approximation,

$$
\rho_{j,t}\approx\rho_{j,0}e^{-\lambda_jT_t},
\qquad
T_t=\sum_{s<t}\eta_s.
$$

The clock \\(T_t\\) is **intrinsic time**. Reducing a direction's error by a fixed factor takes intrinsic time proportional to \\(1/\lambda_j\\).

Loss adds up weighted squared errors across directions. A slow direction contributes little if there was almost no error there to begin with. Learning speed and importance to the loss are different things.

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

### How exponential decays add up to a power law
{: #when-do-these-learning-speeds-produce-a-power-law}

Under a constant, stable schedule, each direction's contribution decays approximately as \\(e^{-2\lambda T}\\). By time \\(T\\), contributions from large-eigenvalue directions have faded substantially, so the remaining response depends mainly on the cumulative weight of eigenvalues near and below \\(1/T\\).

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

The figure below shows how exponential decays across directions add up to forcing or a single-injection memory response.

<figure id="spectral-response-explorer" class="spectral-response research-interactive-figure" data-spectral-response data-src="./assets/data/spectral-response.json?v=response-hues" data-lang="en">
  <img class="spectral-response__fallback" src="./assets/images/spectral-response-static.svg?v=response-hues" alt="32 color-coded groups of spectral contributions add up to the single-injection memory response, with their remaining weights shown at T = 10." loading="lazy" decoding="async">
  <div class="spectral-response__interactive" hidden></div>
  <figcaption class="spectral-response__fallback-note">Diagonal theoretical example with \(W=I\), \(\lambda_j=j^{-0.8}\), \(\theta_j^\star=j^{-0.7}\), and 262,144 directions, in the small-step limit. Both responses are normalized to start at one; memory is the response to a single injection.</figcaption>
</figure>

The experiment below uses the same spectral decay,

$$
\lambda_j=j^{-0.8}.
$$

but changes the target to rapidly decaying coefficients, \\(\lvert\theta_j^\star\rvert^2\propto e^{-j}\\). Directions with smaller eigenvalues therefore carry less of the target. Errors fade slowly in those directions, but there is almost no initial signal to learn there; minibatch sampling can still introduce errors.

<figure id="rapid-target-explorer" class="rapid-target research-interactive-figure" data-rapid-target data-src="./assets/data/rapid-target-response.json?v=20261126" data-lang="en">
  <div class="rapid-target__fallback">
    <img src="./assets/images/main-fig2-forcing.png" alt="Target-weighted forcing decaying faster than every inverse power.">
    <img src="./assets/images/main-fig2-memory.png" alt="The memory of a single noise injection following a three-quarter power-law tail.">
    <img src="./assets/images/main-fig2-loss.png" alt="Small-batch SGD risk crossing into the memory-controlled power-law tail.">
  </div>
  <div class="rapid-target__interactive" hidden></div>
  <figcaption><strong>The weighted mass explains each response’s decay.</strong> Forcing and its weighted mass fall rapidly; the single-injection response and its weighted mass retain a tail close to \(T^{-3/4}\), which SGD loss eventually follows.</figcaption>
</figure>

The loss panel shows how these two contributions shape actual SGD loss: the early decline largely follows forcing, before entering a power-law regime controlled by the history of sampling noise. **The same eigenvalues do not require forcing and memory to follow the same decay law.**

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

A power-law exponent tells us how quickly loss falls, but cannot by itself tell us where the remaining error comes from. Both slowly fading initial error and the lasting effects of training noise can produce power-law tails. Interpreting a learning curve requires separating these contributions, beyond fitting the exponent of their sum.
{: .research-takeaway #loss-slope-takeaway}

The equivalences above apply separately to forcing and the single-injection memory response; they do not directly give the exponent of total loss. Recovering the full SGD loss curve also requires accumulating the effects of successive noise injections.

## 2. How data and training schedules change loss
{: #how-data-and-schedules-change-loss}

### How noise effects decay and accumulate
{: #three-kinds-of-memory}

In intrinsic time, write \\(k(v)\\) for the normalized memory response after a delay \\(v\\): for the constant reference schedule, \\(k(T)=(B/\eta^2)K_W(T)\\). The noise-injection strength is supplied separately. To isolate the response itself, first consider a reference setting with the same noise strength injected per unit of intrinsic time. If \\(k(v)\asymp(1+v)^{-q_{\mathcal K}}\\), the accumulated effects of these injections by time \\(T\\) have order

$$
\int_0^T k(v)\,\mathrm dv
\asymp
\begin{cases}
T^{1-q_{\mathcal K}}, & 0<q_{\mathcal K}<1 \quad(\mathrm{LM}),\\
\log T, & q_{\mathcal K}=1,\\
1, & q_{\mathcal K}>1 \quad(\mathrm{IM}).
\end{cases}
$$

- **Long memory (LM):** Each response fades, but too slowly for the accumulated response to settle under continuing injections. The previous section's \\(q_{\mathcal K}=3/4\\) belongs here: equally strong injections yield an accumulated response that grows as \\(T^{1/4}\\).
- **Integrable memory (IM):** Each response fades fast enough for the accumulated response to approach a finite value even as injections continue.

At the boundary \\(q_{\mathcal K}=1\\), the accumulated response grows logarithmically.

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

The explorer below uses the same decaying injection factor in every region. Start by switching between LM₁ and IM₁: their forcing curves are identical, so the change in loss comes from how long noise effects persist.

<figure class="phase-explorer research-interactive-figure" id="phase-explorer" data-phase-explorer data-map-source="./assets/images/phase-map-paper.svg" data-source="./assets/data/phase-explorer.json?v=20261126-paired" data-lang="en">
  <div class="phase-explorer__fallback">
    <img src="./assets/images/phase-explorer-static.svg" width="780" height="376" alt="Phase map and the LM1 example: loss is the sum of forcing and accumulated memory." loading="lazy">
  </div>
  <div class="phase-explorer__interactive" hidden></div>
  <figcaption><strong>How the response shapes loss.</strong> An idealized surrogate with matched amplitudes, noise level, and injection factor across regions. The loss view shows \(R=F+M\); the response views show \(F\) and the single-injection kernel \(k\), or their time integrals.</figcaption>
</figure>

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

This comparison holds the injection factor fixed; next we ask how learning rate and batch size can change it.

### How learning rate and batch size change loss
{: #how-training-schedules-transform-the-response}

Changing the strength of noise injection can change the shape of a loss curve. In our multi-checkpoint 8-1-1 experiment, starting learning-rate decay from different checkpoints of the same training run produces a downward turn in loss at each stage.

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

Why does taking smaller updates make loss fall faster? These downward turns look as though the model has begun to learn faster, but reducing the error caused by stochastic updates also lowers loss. If annealing helps, why can't a more aggressive schedule keep making loss fall faster?

To separate the two effects, start with plain SGD and return to intrinsic time. Lowering the learning rate both shortens the full-gradient update and reduces its noise; increasing batch size reduces noise without shortening that update. The relevant clock and batch-to-learning-rate ratio are

$$
T_t=\sum_{s<t}\eta_s,
\qquad
r_t=\frac{B_t}{\eta_t}.
$$

An update advances the clock by \\(\eta_t\\) and injects variance at scale \\(\eta_t^2/B_t\\). Dividing by the time elapsed in that update gives the noise scale per unit of intrinsic time:

$$
\frac{\eta_t^2/B_t}{\eta_t}
=\frac{\eta_t}{B_t}
=\frac{1}{r_t}.
$$

\\(T_t\\) records how far the deterministic learning process described earlier has advanced, while \\(1/r_t\\) describes the noise scale per unit of progress. Writing \\(r(T)\\) for the ratio along this clock lets us separate the two effects.

Smaller updates can still make loss fall faster for a while because existing errors fade while new noise keeps adding error. At fixed batch size, lowering the learning rate advances intrinsic time less per update, but also reduces the noise that offsets the decline in loss. If the benefit of noise reduction outweighs the cost of slower progress, loss can drop sharply. This offers one explanation for the 8-1-1 branches above, without implying that the model is learning the signal faster.

This separation also appears in the functional scaling law (FSL) of [Li et al. (2025)](https://arxiv.org/html/2509.19189v4#S3): their kernel-regression theory uses intrinsic time to describe learning progress, the learning-rate-to-batch-size ratio to control noise injection, and a forgetting kernel to track its later effects on loss.

This connects increasing batch size with decaying learning rate ([Smith et al. (2018)](https://arxiv.org/abs/1711.00489)): both reduce noise per unit of intrinsic time. Since earlier noise can still affect loss, we must match the whole ratio path, not just its final value.

The explorer kept one injection factor fixed across regions. We now let the schedule determine that envelope, while the kernel weights how much of each injection remains. Returning to the power-law random-feature model, under stable LM/IM schedules and accounting for noise feedback, prediction risk obeys the scaling relation

$$
R(T)\asymp
F(T)+
\int_0^T
\frac{F(u)+\sigma^2}{r(u)}
\,k(T-u)\,\mathrm du.
$$

Here \\(R\\) is prediction risk, and \\(F\\) is the forcing term in the random-feature model, including the loss floor due to finite width; \\(\asymp\\) allows multiplicative constants.

For a past time \\(u\\), \\(F(u)+\sigma^2\\) represents the noise sources supplied by remaining prediction error and label noise in this scaling relation. Dividing by \\(r(u)\\) lets the schedule adjust the injection strength per unit of intrinsic time; multiplying by \\(k(T-u)\\) gives its contribution at the endpoint \\(T\\). Even without label noise, remaining prediction error still generates minibatch noise, so the integral does not vanish when \\(\sigma^2=0\\).

Label noise adds loss relative to clean-label SGD under the same schedule. Within the power-law range above, even if later injections become very small, early noise still leaves a tail that decays as \\(k(T)\sim T^{-q_{\mathcal K}}\\). The decay exponent of the extra loss therefore cannot exceed \\(q_{\mathcal K}\\). This is the **memory ceiling**.

More aggressive annealing does not guarantee ever-faster loss decay, for two reasons. First, suppressing new noise does not immediately remove earlier noise: the memory ceiling above limits the power-law exponent of this extra loss in intrinsic time, not the short-term rate of decline per token in the figure. Second, lowering the learning rate more aggressively also slows the clock. At fixed batch size and token budget, less intrinsic time accumulates, leaving less progress in both signal learning and the decay of earlier errors. Annealing can therefore reduce new errors, but it cannot bypass the decay of old ones; pushing it too far can slow that decay down.

When both the individual memory response and ratio growth follow power laws, comparing the extra loss with the excess loss of clean-label SGD gives three outcomes:

- **Destroy:** the extra loss does not decay as a positive power.
- **Change:** the extra loss decays more slowly than the excess loss of clean-label SGD and sets a new exponent.
- **Preserve:** the extra loss decays at least as fast, leaving the clean-label SGD exponent unchanged.

The diagram compares the clean-label SGD excess-loss exponent \\(q_0\\), describing decay above its floor as \\(T^{-q_0}\\), with the ratio-growth exponent \\(\vartheta\\), defined by \\(r(T)\sim T^\vartheta\\). Clean-label SGD still includes minibatch noise, so \\(q_0\\) generally differs from the forcing exponent \\(q_{\mathcal F}\\).

<figure class="schedule-explorer research-interactive-figure" id="schedule-explorer" data-schedule-explorer data-map-source="./assets/images/schedule-map-paper.svg" data-lang="en">
  <div class="schedule-explorer__fallback"><img src="./assets/images/main-fig4-schedule-map.png" alt="Phase diagram showing when a schedule preserves, changes, or destroys the power law of clean-label SGD." style="display:block;width:min(100%,570px);height:auto;margin-inline:auto;"></div>
  <div class="schedule-explorer__interactive" hidden></div>
  <figcaption><strong>Preserve, change, or destroy.</strong> Select a region or boundary for an example, or adjust the sliders. The loss curves are asymptotic illustrations.</figcaption>
</figure>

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

Fix \\(q_0\\) and move horizontally to the right, increasing \\(\vartheta\\). If \\(q_0<q_{\mathcal K}\\), we eventually cross from **change** into **preserve**: the extra loss now decays at least as fast as the excess loss of clean-label SGD. If \\(q_0>q_{\mathcal K}\\), our horizontal line stays above the memory ceiling, no matter how far right we go. The extra loss has a decay exponent capped at \\(q_{\mathcal K}\\), so more aggressive noise suppression cannot recover the clean-label SGD exponent.

## 3. Tests in language and image models
{: #from-theory-to-llm-pretraining}

The analysis above separated two effects of a schedule: intrinsic time records how far learning has progressed, and \\(r(T)\\) controls noise injection along the way. Are these quantities still useful for an LLM whose representations keep changing? We first compare different implementations of the same ratio path, then test whether changing that path lets us predict a new loss curve. Finally, we compare an image-classification fit with the input spectrum.

### Lowering learning rate versus increasing batch size
{: #two-implementations-of-the-same-ratio-path}

We first compare two implementations of the same ratio path: we lower the learning rate at fixed batch size in one run and increase the batch size at fixed learning rate in another. We match their clocks and ratio paths.

We made this comparison with a 300M LLM trained using plain SGD on 6.5B OpenWebText tokens. All runs share the first 80% of the token budget, then branch from the same checkpoint for the remaining 20%. In the fixed-batch runs, WSD lowers the learning rate gradually over that tail, while 8-1-1 uses two lower-rate stages of 10% each. If intrinsic time and the ratio path capture the main schedule effects, each learning-rate/batch-size pair should follow nearly the same loss curve.

The opening interactive figure shows the result: each WSD pair and each 8-1-1 pair separates when plotted against optimizer step, but nearly coincides in intrinsic time. The two implementations need different numbers of updates to process the same data, so comparing them directly by step misaligns their training progress.

Blue and orange do not collapse onto a single curve because WSD and 8-1-1 follow different \\(r(T)\\) paths. In these runs, the comparison shows that changing either learning rate or batch size can implement the same path and produce very similar loss responses.

### Fit 8-1-1, predict WSD
{: #fit-one-schedule-and-predict-another}

Different implementations of the same path can align. The next question concerns differences between paths: can a response fitted to the two learning-rate drops in 8-1-1 predict loss under WSD's gradual learning-rate decay?

For LLM validation loss, we fit the component functions rather than use the random-feature model's exact quantities. Our starting point is the practical seven-parameter FSL of [Li et al. (2025)](https://arxiv.org/html/2509.19189v4#A2.SS2), which they fitted on 8-1-1 to predict unseen WSD and cosine curves. We follow that fit-then-transfer protocol and adapt the parameterization: their fixed-batch surrogate describes the response to learning-rate drops, whereas ours weights noise injections directly by the inverse batch-to-learning-rate ratio. This gives a forcing–memory surrogate that also accommodates changing batch size at fixed learning rate:

$$
\widehat L(T)
=L_\infty+A_{\mathcal F}(1+T)^{-q_{\mathcal F}}
+\int_0^T
\frac{A_0+A_1(1+u)^{-q_{\mathcal F}}}{r(u)}
\bigl(1+c_{\mathcal K}(T-u)\bigr)^{-q_{\mathcal K}}
\,\mathrm du.
$$

The formula follows the earlier structure, adding a baseline to the surviving effects of past noise injections:

- \\(L_\infty+A_{\mathcal F}(1+T)^{-q_{\mathcal F}}\\) describes how the baseline falls toward its floor.
- \\(A_0+A_1(1+u)^{-q_{\mathcal F}}\\) splits the noise source into a part that does not decline with time and a part that weakens during training. Dividing by \\(r(u)\\) gives the injection strength after adjustment by the schedule.
- \\(\bigl(1+c_{\mathcal K}(T-u)\bigr)^{-q_{\mathcal K}}\\) describes how much of an injection at time \\(u\\) survives until \\(T\\). Here \\(c_{\mathcal K}\\) sets the time scale of the decay, while \\(q_{\mathcal K}\\) controls its long-time rate.

These components are fitted from loss curves. The baseline is not a separately measured noise-free trajectory, and the source amplitudes \\(A_0,A_1\\) are not fixed by \\(L_\infty,A_{\mathcal F}\\).

<figure class="surrogate-parameters research-interactive-figure" id="surrogate-parameter-explorer" data-surrogate-parameters data-lang="en" data-src="./assets/data/surrogate-parameters.json?v=h3-a0-zero">
  <div class="surrogate-parameters__mount"></div>
  <figcaption><strong>How parameters and LR schedules shape the surrogate.</strong> Defaults come from the 6.5B-token 8-1-1 trajectory in our 124M OpenWebText multi-checkpoint SGD experiment, with A<sub>0</sub> fixed to zero. Its fit error is nearly unchanged from the seven-parameter free fit: a constant source is not needed to fit this trajectory well. The curves evaluate these parameters under ideal schedules. Switch between total loss, forcing (including the floor), and accumulated memory; the lower panel shows LR at the same step. Batch size is 16, and base LR starts at 0.1. The plot starts at step 1,000 but retains memory from step 0. In a single-schedule view, a dotted reference shows the initial fit when it differs from the selected curve. Slider marks indicate initial values.</figcaption>
</figure>

For the opening interactive figure, we fit all seven parameters, including \\(q_{\mathcal K}\\), to validation loss from the fixed-batch 8-1-1 run. We then freeze every parameter and replace only the ratio path with WSD's. No WSD loss after the branch point enters the fit.

The surrogate captures the two stepwise drops of 8-1-1. With WSD's ratio path, it predicts the gradually accelerating decline in the measured loss. The runs share a training prefix, so the test of prediction across schedules is the WSD tail after the branch point.

A learning-curve model should earn our confidence by predicting what happens when training changes.
{: .research-takeaway #prediction-takeaway}

<details markdown="1">
<summary><strong>Experimental setup and surrogate fitting details</strong></summary>

**Training and matching.** The preliminary 30M experiment continued one well-trained plain-SGD checkpoint under eleven ratio paths, all ending at the same intrinsic time. In the 300M comparison, each learning-rate/batch-size pair matches data, intrinsic-time increments, and \\(B/\eta\\) over groups of updates.

**Surrogate parameters.** The seven parameters are the loss floor \\(L_\infty\\), forcing amplitude \\(A_{\mathcal F}\\), source amplitudes \\(A_0,A_1\\), memory time-scale parameter \\(c_{\mathcal K}\\), and exponents \\(q_{\mathcal F},q_{\mathcal K}\\). The approximation separates the effective response as \\(K(n,s)\approx J(T_s)k(T_n-T_s)\\), where \\(J\\) is the source amplitude and \\(k\\) the propagation kernel.

**Fixed-exponent check.** We also fix \\(q_{\mathcal K}=1\\) in the 300M experiment, motivated by the near-one free fits across datasets and model sizes reported in the next section. Fitting the other six parameters to the original, unsmoothed 8-1-1 measurements gives an RMSE of \\(1.31\times10^{-3}\\) nats/token. Freezing all parameters and replacing only the ratio path with WSD's gives a prediction RMSE of \\(1.58\times10^{-3}\\) nats/token on its post-branch tail, which does not enter the fit. These errors belong to the fixed-exponent check; the opening interactive figure uses the free fit.

**Hybrid Muon.** A short calibration selected a different clock and ratio for those runs: \\(\widetilde T=\sum_t\eta_t^2\\) and \\(\widetilde r=B/\eta^2\\). Those calibrated quantities brought its paired curves together as well.

</details>

### The fitted memory exponent is near one
{: #why-does-the-memory-exponent-keep-landing-near-one}

With all seven parameters fitted using only the 8-1-1 curves, the original fits across datasets and model sizes give memory exponents close to one:

| Dataset and setting | \\(q_{\mathcal K}\\) | \\(q_{\mathcal F}\\) |
|---|---:|---:|
| OpenWebText, 124M, 2.5B tokens | 1.017 | 0.374 |
| FineWeb sample-10BT subset, 124M, 2.5B tokens | 0.952 | 0.405 |
| peS2o V2 s2orc full text, 124M, 2.5B tokens | 0.995 | 0.365 |
| OpenWebText, 300M, 6.5B tokens | 0.989 | 0.291 |

We next perform a fixed-exponent scan for the three 124M datasets, refitting the other six parameters on 8-1-1 at each \\(q_{\mathcal K}\\). The curves below show how the 8-1-1 tail error changes with the assumed exponent.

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

When \\(q_{\mathcal K}=1\\), the surrogate's kernel decays as \\(1/(T-u)\\) over sufficiently long time intervals. This is the boundary described earlier between a finite cumulative response and one that keeps growing; at the boundary, the accumulated response to equal-strength injections grows logarithmically. These fitted response exponents therefore sit close to the theoretical LM/IM boundary.

The following plot compares token frequencies in those same three training corpora.

<figure class="corpus-zipf research-interactive-figure" id="corpus-zipf-explorer" data-corpus-zipf data-lang="en" data-src="./assets/data/corpus-zipf.json">
  <div class="corpus-zipf__mount"></div>
  <figcaption><strong>Token frequency versus rank on log–log axes:</strong> exact GPT-2 counts from each frozen 2.5B-token training corpus, including end-of-text markers. The dashed line is a normalized 1/r reference, not a fitted curve.</figcaption>
</figure>

<details markdown="1">
<summary><strong>Token counts and the Zipf reference</strong></summary>

We count all 2,500,000,256 token positions in each frozen OpenWebText, FineWeb sample-10BT, and peS2o V2 s2orc training corpus. Frequency is count divided by this total, including end-of-text tokens; ranks sort counts from largest to smallest. Unobserved token types are omitted from the logarithmic plot.

The reference is \\(p(r)=1/(H_V r)\\), where \\(H_V=\sum_{j=1}^{V}1/j\\) and the GPT-2 vocabulary size is \\(V=50{,}257\\). The [count data and source hashes](./assets/data/corpus-zipf.json) preserve the corpus identities. This comparison does not determine the memory exponent \\(q_{\mathcal K}\\).

</details>

One possible explanation is that different text corpora share statistical structure, giving the model's noise responses similar decay patterns. Another is that representation learning and optimization gradually shape similar effective spectra, bringing the memory exponent close to one. In future work, we will test these conjectures and study how data and training dynamics together affect \\(q_{\mathcal K}\\) in LLMs, and why it is close to one in these experiments.

### Image classification: loss fit and pixel spectrum
{: #image-classification-and-pixel-spectrum}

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

## Further reading
{: #further-reading}

- **Empirical scaling laws:** [Kaplan et al. (2020)](https://arxiv.org/abs/2001.08361), Scaling Laws for Neural Language Models. How language-model loss depends on model size, data, and compute.
- **Spectral models:** [Paquette et al. (2024)](https://proceedings.neurips.cc/paper_files/paper/2024/hash/1dccfc3ee01871d05e33457c61037d59-Abstract-Conference.html), 4+3 Phases of Compute-Optimal Neural Scaling Laws. A solvable model connecting data and target structure to compute-optimal regimes.
- **Learning rate and batch size:** [Smith et al. (2018)](https://arxiv.org/abs/1711.00489), Don't Decay the Learning Rate, Increase the Batch Size. Experiments replacing learning-rate decay with batch-size growth.
- **Predicting full trajectories:** [Li et al. (2025)](https://arxiv.org/abs/2509.19189), Functional Scaling Laws in Kernel Regression: Loss Dynamics and Learning Rate Schedules. Intrinsic-time theory and surrogate prediction of LLM learning curves.
- **Optimal schedules:** [Bordelon and Mori (2026)](https://arxiv.org/abs/2602.04774), Theory of Optimal Learning Rate Schedules and Scaling Laws for a Random Feature Model. How optimal annealing depends on the spectrum and task.

---

*This post is based on From Spectra to Joint Schedules in LLM Pre-training: 3+3(+2) Scaling-Law Regimes ([Wang et al. (2026)](https://arxiv.org/abs/2609.40148)), joint work by Yichen Wang, Fanghui Liu, and Yudong Chen.*
