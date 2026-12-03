---
layout: single
title: "What can a simple model tell us about LLM training?"
date: 2026-09-28
permalink: /posts/power-laws/
redirect_from:
  - /posts/when-do-learning-curves-follow-power-laws/
  - /posts/power-laws-have-a-clock/
excerpt: "A response model fitted to one 300M language-model run predicts loss under a different schedule. Two exponents from the same fit locate the run on a phase diagram derived from random-feature SGD."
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
  # The two editions share estimates for the main article and optional details.
  main_minutes: 19
  optional_minutes: 20
  navigation_label: Article navigation
  sections_label: Article sections
  title: On this page
  overview_label: Overview
  sections:
    - title: "Where does this language model sit on the phase diagram?"
      id: where-do-llms-land
    - title: "What can we calculate in a simple model?"
      id: why-sgd-has-memory
    - title: "How do the two axes arise from the spectrum?"
      id: where-power-law-decay-comes-from
    - title: "What does a change of schedule do in the simple model?"
      id: how-data-and-schedules-change-loss
      subsections:
        - title: "Annealing reduces new noise while earlier noise persists"
          id: how-training-schedules-transform-the-response
    - title: "Do the predicted responses appear in language models?"
      id: from-theory-to-llm-pretraining
      subsections:
        - title: "Two implementations of the same path"
          id: two-implementations-of-the-same-ratio-path
        - title: "When the path changes, can the same parameters predict the loss?"
          id: fit-one-schedule-and-predict-another
        - title: "What happens if decay starts at a different checkpoint?"
          id: why-loss-drops-when-learning-rate-falls
    - title: "How precisely can we locate the LLM fits?"
      id: why-does-the-memory-exponent-keep-landing-near-one
    - title: "From predicting a trajectory to understanding its place on the map"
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

Can a record of training under one learning-rate schedule tell us what loss a language model will reach under another? Using responses derived from a simple random-feature model, we fitted the 8-1-1 trajectory of a 300M language model. That fit predicted validation loss when training resumed from the same checkpoint under a different schedule, warmup–stable–decay (WSD).
{: .research-lead #introduction}

Select “WSD prediction” in the animation. The dark orange line is the 8-1-1 run we used for fitting. Keeping all seven parameters fixed and feeding in the WSD schedule gives the long blue dashes. The solid blue curve shows what we measured when we ran WSD.

<figure id="training-clock-animation" class="research-interactive-figure">
  <div data-training-clock data-clock-src="./assets/data/training-clock.json" data-lang="en">
    <img class="training-clock__fallback" src="./assets/images/training-clock-static.svg" alt="The paired WSD and 8-1-1 validation trajectories in intrinsic time; select a stage to compare clocks, fits, and frozen predictions." width="800" height="460" loading="eager" fetchpriority="high" decoding="async">
  </div>
  <figcaption id="training-clock-setup"><strong>Predicting WSD from 8-1-1.</strong> The gray curve is the shared prefix of a 300M nanoGPT trained on OpenWebText with plain SGD at a constant learning rate and batch size. After the fork, 8-1-1 lowers the learning rate in two steps (orange) and WSD lowers it gradually (blue). The darker curve of each color varies the learning rate at fixed batch size. The lighter one varies the batch size at fixed learning rate to match the entire \(B/\eta\) path. Following the fit-then-transfer protocol of <a href="https://arxiv.org/html/2509.19189v4#S6.SS2">Li et al. (2025)</a>, we fitted our reparameterized functional scaling law (FSL) to the dark orange curve. WSD loss enters only when we evaluate the prediction.</figcaption>

</figure>

## Where does this language model sit on the phase diagram?
{: #where-do-llms-land}

The fit that predicted the WSD trajectory also gave us a point on a map. Two of its parameters are \\((q_{\mathcal F},q_{\mathcal K})=(0.291,0.989)\\). In the simple model, \\(q_{\mathcal F}\\) measures how quickly the learnable part of the initial error fades. The memory exponent \\(q_{\mathcal K}\\) measures how quickly the effect of one fresh noise injection fades with age. The paper uses these responses to distinguish \\(3+3(+2)\\) propagation regimes. Estimating their exponents from an LLM run lets us place it on the same diagram.

Find the highlighted 300M run. Its forcing exponent is well below one, and its memory exponent is just below the line \\(q_{\mathcal K}=1\\). Above that line, the total surviving weight of a steady stream of equal injections stays bounded. Below it, the weight keeps accumulating. The theory supplies that boundary. Fitting the LLM’s training curve tells us where to put the point.

<figure class="phase-explorer research-interactive-figure" id="phase-explorer" data-phase-explorer data-map-source="./assets/images/phase-map-paper.svg" data-source="./assets/data/phase-explorer.json?v=20261203-fit-overview" data-lang="en">
  <div class="phase-explorer__fallback">
    <img src="./assets/images/phase-explorer-static.svg?v=20261203-fit-overview" width="780" height="376" alt="Full propagation map and language-model fits, with qK from 0 to 2 and a horizontal reference at one." loading="lazy">
  </div>
  <div class="phase-explorer__interactive" hidden></div>
  <figcaption><strong>Response exponents across training settings.</strong> The ring marks the 300M fit used to predict WSD in <a href="#training-clock-animation">Figure</a>. Compare each point with the horizontal line at one before zooming in. Select a fit to see both exponents, its training clock, and its fitting protocol.</figcaption>
</figure>

The default view shows 24 primary fits from natural-text training runs. The horizontal line marks the theoretical boundary \\(q_{\mathcal K}=1\\). On a vertical scale from 0 to 2, both the cluster and the exceptions are visible. The median is 0.956, and 20 of the 24 points fall between 0.8 and 1.2. The two lower points come from hybrid Muon and full-run cosine. The two higher ones come from larger-batch SGD. Each point uses its own fitting window and clock. Some checkpoint and schedule branches share a training prefix, so the count describes the plotted fits.

| Fit setting | \\(q_{\mathcal K}\\) |
|---|---|
| Four baseline SGD runs (124M / 300M) | 0.952–1.017 |
| 8-1-1 at peak LR 0.1 (124M / 300M) | 0.948, 0.960 |
| 124M SGD, four checkpoints from earliest to latest | 0.942, 0.852, 1.018, 0.953 |
| 124M Adam, the same four fork positions | 0.999, 0.939, 0.959, 1.063 |
| 124M SGD, fits to five WSD runs (peak LR 0.0025–0.1) | 0.869–0.972 |
| 300M SGD, three larger-batch 8-1-1 fits | 1.116–1.232 |
| 300M hybrid Muon, 8-1-1 | 0.794 |
| 300M SGD, cosine from initialization | 0.452 |

The two peak-LR 0.1 fits come from the paper’s cross-schedule tests. In the checkpoint experiment, we fork at 0.65B, 1.30B, 2.60B, and 5.20B tokens and freely fit seven parameters to each 8-1-1 trajectory. Both the SGD and Adam checkpoint fits use \\(T=\sum_t\eta_t\\). The hybrid Muon fit uses the normalized square clock \\(T=\sum_t(\eta_t/\eta_{\rm base})^2\\). The clock determines how we measure the age of a disturbance, so it matters when comparing exponents across optimizers.

<details markdown="1">
<summary>Coordinates of the 300M fit from Figure 1 and the three baseline 124M fits</summary>

| Training data and model | Tokens | \\(q_{\mathcal F}\\) | \\(q_{\mathcal K}\\) |
|---|---:|---:|---:|
| OpenWebText, 300M ([Figure](#training-clock-animation)) | 6.5B | 0.291 | 0.989 |
| OpenWebText, 124M | 2.5B | 0.374 | 1.017 |
| FineWeb, 124M | 2.5B | 0.405 | 0.952 |
| peS2o V2, 124M | 2.5B | 0.365 | 0.995 |

</details>

To see why these coordinates connect a language model to the theory, return to the model in which we can calculate both responses exactly.

## What can we calculate in a simple model?
{: #why-sgd-has-memory}

Start with a model in which we can follow both the target error and a perturbation from one update to the next. A fixed random linear map transforms Gaussian inputs, and online SGD trains only the output weights with squared loss and freshly sampled minibatches. The labels may contain independent mean-zero noise.

Conditional on the fixed features, the expected squared prediction error relative to the noiseless target, \\(R_t\\), satisfies an exact recursion:

$$
R_t=F_t+\sum_{s<t}K_{t,s}\bigl(R_s+\sigma^2\bigr).
$$

The forcing term \\(F_t\\) describes how the initial target error propagates without feedback. The memory kernel \\(K_{t,s}\\) describes how error injected at step \\(s\\) affects step \\(t\\). The noise source includes both the remaining prediction error \\(R_s\\) and the label-noise variance \\(\sigma^2\\). Minibatch sampling can therefore produce memory even when the labels are perfectly clean.

Let \\(\eta_t\\) be the learning rate, \\(B_t\\) the batch size, and \\(\xi_t\\) the minibatch gradient error. A single SGD update takes the form

$$
\theta_{t+1}=\theta_t-\eta_t\nabla\mathcal L(\theta_t)-\eta_t\xi_t.
$$

Conditional on the current parameters, independent sampling gives \\(\xi_t\\) mean zero and covariance \\(\Sigma(\theta_t)/B_t\\), where \\(\Sigma\\) is the covariance of the single-example gradient. The variance of the parameter perturbation at each step therefore scales as \\(\eta_t^2/B_t\\).

The size of a perturbation is only half the story. The next update starts from the perturbed parameters, as does the update after that. The effect of a past disturbance may fade quickly or persist for many steps. We call this dependence on the past memory. Here it means how long a single random perturbation continues to affect loss.

This equation gives the two coordinates their meaning. We can calculate both responses in the random-feature model. In an LLM, the observable is validation cross-entropy. We estimate the two response rates from that curve and test the resulting model on a change of schedule.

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

**2. How one perturbation travels through later updates.** Define the full-gradient update map \\(D_t\\) and its reference trajectory \\(\bar\theta_t\\) by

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

Here \\(A_t\\) is the update Jacobian along the reference trajectory. The product describes how later updates reshape the original perturbation. The empty product is \\(I\\).

**3. How the perturbation changes the final loss.** Let \\(L_{\mathrm{val}}\\) be the validation loss. Define \\(G_{n,s}(\theta)\\) as the final validation loss obtained by starting from \\(\theta\\) at update \\(s\\) and following the remaining full-gradient updates. Thus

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

The propagation matrices thus enter the curvature of the future loss. The first term measures how loss responds to the spread in final parameters. The second captures the shift in their mean caused by nonlinear updates. A perturbation with mean zero can acquire a nonzero mean under nonlinear propagation. Both contribute at second order, so both must be retained.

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

**4. Adding the effects of all updates.** A telescoping sum cancels the intermediate future-loss values, leaving the difference between the final SGD loss and the noise-free baseline,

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

This calculation retains the effects of earlier noise because \\(\theta_s\\) already depends on all preceding batches. The average defining \\(K(n,s)\\) therefore includes how earlier noise changes the state reached at update \\(s\\).

**5. The error left by the approximation.** Let \\(M_{n,s}\\) uniformly bound \\(\|\nabla^3G_{n,s+1}\|\\) along the Taylor segments, over the sampled histories under consideration. Then

$$
|\mathcal E_n|
\le\frac16\sum_{s<n}
M_{n,s}\eta_s^3\mathbb E\|\xi_s\|^3.
$$

Omitting \\(\mathcal E_n\\) gives the second-order response approximation. At fixed horizon, scaling the sampling noise by \\(\epsilon\\) makes the retained noise contribution quadratic in \\(\epsilon\\) to leading order, while the remainder is \\(O(\epsilon^3)\\), under uniform derivative and third-moment bounds.

The coefficient \\(K(n,s)\\) thus measures how noise added at update \\(s\\) affects loss at update \\(n\\), accounting for the states reached during training. Describing how that response changes over time by a power law with a positive decay exponent requires further modeling. The next sections explain how the spectral model produces such a law and how the LLM experiments test whether it predicts loss under a new schedule.

</details>

<details markdown="1">
<summary><strong>Derivation: relating bias–variance to forcing–memory</strong></summary>

In the Gaussian random-feature model above, assume further that the noise-free target is realizable and that label noise has mean zero and is independent of the input. Fix the features, the input distribution, and the predetermined learning-rate and batch-size schedules. Here \\(K_{t,s}\\) does not depend on the initial error or label-noise variance, so the following two processes use the same kernel.

Only in this derivation, \\(B_t\\) denotes source bias. Batch size still follows the original schedule.

**1. Remove label noise and retain minibatch sampling.** Keep the original initialization and set \\(\sigma^2=0\\). The Volterra equation gives the error of clean-label SGD,

$$
B_t=F_t+\sum_{s<t}K_{t,s}B_s.
$$

Source bias therefore includes the sampling effects of clean-label training as well as \\(F_t\\).

**2. Remove the initial error and retain label noise.** Starting from zero initial prediction error makes the forcing term zero, giving

$$
V_t=\sum_{s<t}K_{t,s}(V_s+\sigma^2).
$$

Zero initial error means that the model already makes the correct noise-free predictions at the start of training. Its parameters can be nonzero. This process isolates label noise and its subsequent effects.

**3. Add the two recurrences.** This gives

$$
B_t+V_t
=F_t+\sum_{s<t}K_{t,s}(B_s+V_s+\sigma^2).
$$

This is the same recurrence as for \\(R_t\\). Since \\(B_0=R_0\\), \\(V_0=0\\), and each step depends only on earlier times, induction gives \\(R_t=B_t+V_t\\). Substituting the expression for \\(B_t\\) gives the two groupings of the same error, by source (bias and variance) or by propagation (forcing and memory).

</details>

## How do the two axes arise from the spectrum?
{: #where-power-law-decay-comes-from}

First set aside newly injected noise. In the quadratic loss in [Figure](#fast-slow-landscape), the curvature varies by direction. A steeper direction has a larger gradient, so the same parameter error typically shrinks faster there. Flatter directions take longer.
{: #different-directions-learn-at-different-speeds}

<figure id="fast-slow-landscape" class="research-interactive-figure curvature-landscape" data-curvature-landscape data-lang="en">
  <a class="curvature-landscape__fallback" href="./assets/images/fast-slow-landscape.png" aria-label="Enlarge the landscape illustration of fast and slow directions">
    <img src="./assets/images/fast-slow-landscape.png" alt="Left: a steep blue cross-section and a flatter orange cross-section of the same quadratic loss landscape. Right: the two directions at the same scale, starting from the same parameter error and taking four full-gradient updates at the same learning rate. The error shrinks much more in the blue direction than in the orange direction." width="2271" height="1091" loading="lazy" decoding="async" style="display:block;width:100%;height:auto;">
  </a>
  <div class="curvature-landscape__interactive" hidden></div>
  <figcaption><strong>At the same step size, each update removes a larger fraction of the error in the steeper direction.</strong> <span class="curvature-landscape__interactive-note">Thick colored paths show the updates already taken. Open circles mark the starting points.</span></figcaption>
</figure>

Write \\(\lambda\\) for the curvature along one direction and \\(T=\sum_{s<t}\eta_s\\) for intrinsic time, the cumulative learning rate. In the small-step approximation, the squared error in that direction decays as \\(e^{-2\lambda T}\\). By time \\(T\\), most of the error has disappeared from directions with \\(\lambda\\) much larger than \\(1/T\\). Directions with \\(\lambda\\) near or below \\(1/T\\) still carry error. This intuition also appears in the FSL paper ([Li et al., 2025](https://proceedings.neurips.cc/paper_files/paper/2025/file/92abec9d3f278c648dfe99c8b8f35954-Paper-Conference.pdf#page=31)).

This gives a moving spectral threshold. As training progresses, the remaining loss depends increasingly on directions with smaller eigenvalues. Roughly speaking, how much of the error weight lies below the threshold \\(1/T\\)?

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

Larger eigenvalues give shorter learning times, while smaller eigenvalues give more persistent errors. At time \\(T\\), modes with \\(\lambda_jT\gg1\\) have largely decayed, while those with \\(\lambda_jT\ll1\\) remain close to their initial values.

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

$$
\text{cumulative weight below threshold } x\ \propto\ x^q\quad\Longrightarrow\quad\text{remaining response at time } T\ \propto\ T^{-q}.
$$

Individual directions decay exponentially, yet summing over many directions with different time scales can produce a power law. What matters is the cumulative weight. Knowing whether the \\(j\\)th eigenvalue happens to follow a particular power law does not settle the question.
{: #when-do-these-learning-speeds-produce-a-power-law}

Forcing and memory also use different weights. For forcing, what matters is how much target energy lies in slow directions. In our model, the spectral weight for a single noise injection is proportional to the square of the eigenvalue. A direction may carry almost no initial signal to learn and still carry error from a stochastic update.

<figure id="spectral-response-explorer" class="spectral-response research-interactive-figure" data-spectral-response data-src="./assets/data/spectral-response.json?v=20261202-eight-directions" data-lang="en">
  <img class="spectral-response__fallback" src="./assets/images/spectral-response-static.svg?v=20261202-spectral-views" alt="32 color-coded groups of spectral contributions add up to the single-injection memory response, with their remaining weights shown at T = 10." loading="lazy" decoding="async">
  <div class="spectral-response__interactive" hidden></div>
  <figcaption class="spectral-response__fallback-note">Diagonal theoretical example with \(W=I\), \(\lambda_j=j^{-0.8}\), \(\theta_j^\star=j^{-0.7}\), and 262,144 directions, in the small-step limit. Both responses are normalized to start at one. Memory here is the response to a single injection.</figcaption>
</figure>

[Figure](#spectral-response-explorer) adds the contributions from individual eigendirections to obtain the response as it decays over time. [Figure](#rapid-target-explorer) tests the paper’s prediction for that decay. The left panel shows forcing and the middle panel shows memory from a single injection. In each, the light staircase sums the weights of slow directions with \\(\lambda_j\le 1/T\\). If this cumulative spectral weight decays as \\(T^{-q}\\) over the range of scales where the theory applies, the corresponding dark response curve should have the same exponent \\(q\\).
{: #from-one-update-to-loss}

<figure id="rapid-target-explorer" class="rapid-target research-interactive-figure" data-rapid-target data-src="./assets/data/rapid-target-response.json?v=20261202-single-updates" data-lang="en">
  <div class="rapid-target__fallback">
    <img src="./assets/images/main-fig2-forcing.png" alt="Target-weighted forcing decaying faster than every inverse power.">
    <img src="./assets/images/main-fig2-memory.png" alt="The memory of a single noise injection following a three-quarter power-law tail.">
    <img src="./assets/images/main-fig2-loss.png" alt="Small-batch SGD risk crossing into the memory-controlled power-law tail.">
  </div>
  <div class="rapid-target__interactive" hidden></div>
  <figcaption><strong>Cumulative spectral weight and response decay.</strong> Here \(\lambda_j=j^{-0.8}\) and \(\lvert\theta_j^\star\rvert^2\propto e^{-j}\). In the left panel, little target energy lies in slow directions, so both the orange staircase and forcing fall faster than any inverse power. The middle panel weights each direction by \(\lambda_j^2\). Its blue staircase and single-injection response \(k(T)\) run nearly parallel with slope about \(-3/4\) in the scaling window. On the right, accumulated memory dominates late in training. Open circles show the mean loss over 20 SGD runs.</figcaption>
</figure>

These examples show why observing a power law in the loss does not identify its origin. Both the signal the model has yet to learn and the lingering effects of training noise can produce a power law. Different mechanisms can give exactly the same slope, so the exponent of the total loss alone cannot tell us which mechanism produced it.
{: #loss-slope-takeaway}

Under a fixed learning rate and batch size, one slope may describe loss throughout a scaling window. But changing the schedule changes the stream of noise injections. In intrinsic time, an unchanged forcing-dominated tail can retain its exponent, while a memory-dominated tail can acquire a different exponent. Distinguishing those two possibilities is what makes the separate response coordinates useful.

A power law need not persist. With only finitely many positive eigenvalues, even the slowest positive mode eventually decays exponentially. If the spectrum has scale structure over a finite range, the power law typically lasts only over the corresponding window in time.

Our theory turns the moving spectral threshold into a necessary and sufficient criterion for each component. In the paper’s large-width, long-time limit and under its spectral-window conditions, forcing or single-injection memory has a power-law tail if and only if its cumulative weight at small eigenvalues has the corresponding asymptotic form. This criterion applies separately to the two components. It does not give a necessary and sufficient condition for a power law in arbitrary total loss or in a real LLM. Total loss also includes the accumulation of past disturbances and their feedback.

<details markdown="1">
<summary>Derivation of the cumulative weights at small eigenvalues for the two responses</summary>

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

The first line adds up the target energy in these directions. The second adds up the weights of the response to a single noise injection. When these totals follow power laws near small eigenvalues, denote their positive exponents by \\(q_{\mathcal F}\\) and \\(q_{\mathcal K}\\), respectively.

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

</details>

<details id="spectral-examples-details" markdown="1">
<summary>More examples: when power laws hold and when they do not</summary>

The six constructions in [Figure](#spectral-examples-explorer) compare power laws, logarithmic corrections, periodic modulation, and exponential decay, showing how the spectrum and target shape learning curves.

<figure id="spectral-examples-explorer" class="spectral-examples rapid-target research-interactive-figure" data-spectral-examples data-src="./assets/data/spectral-examples.json?v=20261127-spectra" data-lang="en">
  <div class="spectral-examples__fallback">
    <table aria-label="Six spectral constructions and their decay behavior">
      <thead><tr><th scope="col">Construction</th><th scope="col">Behavior in the scaling window</th></tr></thead>
      <tbody>
        <tr><th scope="row">Power-law baseline</th><td>Loss follows approximately \(T^{-1/2}\).</td></tr>
        <tr><th scope="row">Sparse target</th><td>Irregular target coordinates retain the same \(T^{-1/2}\) loss decay.</td></tr>
        <tr><th scope="row">Stretched-exponential spectrum</th><td>Loss follows \(T^{-1}(\log T)^{-2}\), a power law with a logarithmic correction.</td></tr>
        <tr><th scope="row">Geometric spectrum</th><td>Loss has order \(T^{-7/4}\) with bounded log-periodic modulation.</td></tr>
        <tr><th scope="row">Rapidly decaying target</th><td>Forcing decays faster than any inverse power. SGD loss then crosses to a \(T^{-3/4}\) memory tail.</td></tr>
        <tr><th scope="row">Gapped spectrum</th><td>Stable, zero-floor clean loss relaxes exponentially.</td></tr>
      </tbody>
    </table>
  </div>
  <div class="spectral-examples__interactive" hidden></div>
  <figcaption>Each response and its weighted-mass curve share a normalization. The loss curves come from actual minibatch SGD, and the power-law behavior is shown within finite-width scaling windows.</figcaption>
</figure>

</details>

In the canonical power-law random-feature model the eigenvalues and target coefficients obey \\(\lambda_j=j^{-2\alpha}\\) and \\(\theta_j^\star=j^{-\beta}\\). The moving cutoff \\(\lambda_j\simeq 1/T\\) reaches index \\(j\simeq T^{1/(2\alpha)}\\). When \\(2\alpha+2\beta>1\\) and \\(\alpha>1/4\\), summing the remaining target weights and squared eigenvalues gives the population response exponents

$$
q_{\mathcal F}=\frac{2\alpha+2\beta-1}{2\alpha},\qquad
q_{\mathcal K}=2-\frac{1}{2\alpha}.
$$

\\(\alpha,\beta\\) describe differences **across feature directions**. They specify how eigenvalues and target coefficients decay with the direction index. \\(q_{\mathcal F},q_{\mathcal K}\\) describe changes **during training**. They specify how quickly the initial error decays and how long the effect of a single noise injection lasts. These two time responses enter comparisons between training schedules directly. Even when the underlying spectrum and target coefficients do not follow regular power laws, the two exponents remain meaningful as long as the responses have power-law tails.
{: #why-response-exponents}

Return to [Figure](#phase-explorer). Three comparisons organize the map. The line \\(q_{\mathcal K}=1\\) separates long from integrable memory. For a pure \\(1/v\\) memory tail, accumulation at constant injection strength grows logarithmically on the line. The line \\(q_{\mathcal F}=1\\) marks where forcing becomes integrable, and \\(q_{\mathcal F}=q_{\mathcal K}\\) marks where the two decay rates exchange order. Together they give three long-memory and three integrable-memory regimes. For \\(0<\alpha<1/4\\), the squared spectral mass grows with width. The two finite-bulk regimes retain this width dependence, which is why they enter separately in \\(3+3(+2)\\).
{: #three-kinds-of-memory}

## What does a change of schedule do in the simple model?
{: #how-data-and-schedules-change-loss}

A point on the phase diagram tells us how an old error fades. To predict a whole trajectory we also need to know when new errors enter and how large they are. In plain SGD, one update advances intrinsic time by \\(\eta_t\\) and injects variance on the scale of \\(\eta_t^2/B_t\\). Dividing by the advance in intrinsic time gives the injection scale per unit of that time.

$$
T_t=\sum_{s<t}\eta_s,\qquad r_t=\frac{B_t}{\eta_t},\qquad \frac{\eta_t^2/B_t}{\eta_t}=\frac{1}{r_t}.
$$

\\(T\\) tracks cumulative progress in deterministic learning. The reciprocal of \\(r\\) controls how much sampling noise accompanies that progress. Lowering the learning rate at fixed batch size or increasing the batch size at fixed learning rate reduces the noise per unit of intrinsic time. This relationship is consistent with work on [batch-size scaling](https://arxiv.org/abs/1711.00489) and [functional scaling laws](https://arxiv.org/abs/2509.19189).

Matching two training schedules requires matching the entire path \\(r(T)\\). Even if their final learning rates and batch sizes agree, differences in earlier noise injections can lead to different losses later.

Let \\(k(v)\\) denote how much of the effect of one injection remains after an elapsed intrinsic time \\(v\\). Summing the contributions of earlier injections gives

$$
\text{cumulative effect}\ \approx\ \int_0^T\frac{\text{noise source at time }u}{r(u)}\,k(T-u)\,\mathrm du.
$$

In the tractable model, this relation follows under the paper’s stability and propagation conditions. For an LLM, it motivates an approximate response model whose predictions we can test. Its exact form need not hold for an arbitrary neural network.

### Annealing reduces new noise while earlier noise persists
{: #how-training-schedules-transform-the-response}

If \\(r(T)\\) grows faster late in training, less new noise is injected. Disturbances injected earlier still have to decay according to \\(k(T)\\). In the paper’s power-law window and under its stated conditions, the additional response to label noise, measured relative to clean-label SGD under the same schedule, cannot decay with an exponent greater than \\(q_{\mathcal K}\\). This upper bound is the memory ceiling.

A schedule can preserve the decay exponent of clean-label SGD or allow a more slowly decaying noise response to dominate and change the exponent. If the additional response ceases to decay as a positive power, the original power-law decay breaks down. Clean-label SGD still has minibatch noise, so its exponent generally differs from the forcing exponent.

[Figure](#schedule-explorer) compares the clean-label SGD excess-loss exponent \\(q_0\\), which describes how the loss above its floor decays as \\(T^{-q_0}\\), with the ratio growth exponent \\(\vartheta\\), defined by \\(r(T)\sim T^\vartheta\\). Clean-label SGD still has minibatch noise, so \\(q_0\\) generally differs from the forcing exponent \\(q_{\mathcal F}\\).

<figure class="schedule-explorer research-interactive-figure" id="schedule-explorer" data-schedule-explorer data-map-source="./assets/images/schedule-map-paper.svg" data-lang="en">
  <div class="schedule-explorer__fallback"><img src="./assets/images/main-fig4-schedule-map.png" alt="Phase diagram showing when a schedule preserves, changes, or destroys the power law of clean-label SGD." style="display:block;width:min(100%,570px);height:auto;margin-inline:auto;"></div>
  <div class="schedule-explorer__interactive" hidden></div>
  <figcaption><strong>Preserve, change, or destroy.</strong> Select a region or boundary for an example, or adjust the parameters with the sliders. The right panel illustrates the asymptotic behavior.</figcaption>
</figure>

<details markdown="1">
<summary>The three error curves and their tail behavior</summary>

The three curves show the clean excess loss \\(E_0=R_0-R_{\mathrm{app}}\\), the additional error from label noise \\(\Delta R=R_\sigma-R_0\\), and their sum \\(E_\sigma=E_0+\Delta R\\). Clean-label SGD already includes sampling effects, so \\(E_0\\) differs from the forcing term and \\(\Delta R\\) accounts for only part of memory.

The right panel of [Figure](#schedule-explorer) uses normalized tail examples with \\(T\geq1\\) and \\(a=0.35\\).

$$
E_0(T)=T^{-q_0},
\qquad
\Delta R(T)=
\begin{cases}
aT^{-q_{\mathcal K}}\!\left[1+q_{\mathcal K}\displaystyle\int_1^T u^{-\vartheta}\,\mathrm du\right], & \mathrm{LM},\\[6pt]
\dfrac a2\left(T^{-\vartheta}+T^{-q_{\mathcal K}}\right), & \mathrm{IM}.
\end{cases}
$$

These examples illustrate asymptotic exponents. A full SGD trajectory also includes the earlier stages of training. On stable branches with power-law decay, the exponents satisfy

$$
q_{\mathcal N}=\min\!\left\{q_{\mathcal K},\;\vartheta+\min\{q_{\mathcal K},1\}-1\right\},
\qquad q_{\mathrm{total}}=\min\{q_0,q_{\mathcal N}\}.
$$

The LM example retains the logarithmic factor at \\(\vartheta=1\\). The two presets use \\(q_{\mathcal K}=0.65\\) and \\(1.45\\), away from the other critical value \\(q_{\mathcal K}=1\\). At \\(q_{\mathcal N}=q_0\\), the power-law exponent is preserved, though the leading coefficient or a slowly varying factor may change. On the red boundary, the extra error does not decay as a positive power. The gray region falls outside the uniform stability condition, so no loss curves are shown there. Holding \\(q_0\\) fixed makes the comparison conditional. Changing a real schedule can also change its clean exponent.

</details>

Does faster growth of \\(r(T)\\) have a similar effect in a language model? In a separate 30M OpenWebText experiment, eleven plain-SGD branches started from the same checkpoint with batch size 8. We varied only the learning-rate schedule to make the ratio grow at different rates. At the same final intrinsic time, faster ratio growth gave lower validation cross-entropy, with diminishing gains at the largest exponents. The runs used different numbers of tokens and updates. This single-seed comparison tests the qualitative response in total loss. A direct measurement of the theoretical noisy–clean gap would require another observable.

## Do the predicted responses appear in language models?
{: #from-theory-to-llm-pretraining}

We can now read the animation in [Figure](#training-clock-animation) as two tests of the simple model. First, if two implementations deliver the same injection history in intrinsic time, do their measured losses track each other? Second, if we change that history, can the response fitted to one run predict the other?

### Two implementations of the same path
{: #two-implementations-of-the-same-ratio-path}

We trained a 300M nanoGPT with plain SGD on 6.5B OpenWebText tokens. All runs share the first 80% of the token budget and then branch from the same checkpoint. One implementation fixes the batch size and varies the learning rate. The other fixes the learning rate and varies the batch size. Grouping updates lets us match the amount of data processed, the increment in intrinsic time, and \\(B/\eta\\) in each group.

WSD and 8-1-1 give two different paths. WSD lowers the learning rate gradually during the tail. The 8-1-1 schedule has two successive stages at lower learning rates. For each path, we compare the two implementations described above.

[Figure](#training-clock-animation) lets you switch the horizontal axis between update count and intrinsic time. The paired curves separate when plotted against updates. In intrinsic time, the two implementations of a given ratio path nearly coincide. The difference between WSD and 8-1-1 persists. In these runs, changing the path alters the loss, while changing how the learning rate and batch size implement a given path has a much smaller effect.

### When the path changes, can the same parameters predict the loss?
{: #fit-one-schedule-and-predict-another}

The second test follows the procedure of [Li et al.](https://arxiv.org/abs/2509.19189) for fitting one schedule and predicting another. We write noise injection directly as a function of the joint ratio \\(r(T)\\), so the same model also describes training at a fixed learning rate with a changing batch size.

The predicted loss has three contributions. They are the loss floor, a baseline that decays with intrinsic time, and the effects of earlier noise injections that remain at time \\(T\\).

$$
\widehat L(T) = L_\infty + A_{\mathcal F}(1+T)^{-q_{\mathcal F}} + \int_0^T \frac{A_0+A_1(1+u)^{-q_{\mathcal F}}}{r(u)\bigl(1+c_{\mathcal K}(T-u)\bigr)^{q_{\mathcal K}}}\,\mathrm du.
$$

In the numerator of the integral, \\(A_0\\) is the constant part of the noise source and \\(A_1(1+u)^{-q_{\mathcal F}}\\) is the part that decays during training. The injection strength at time \\(u\\) also depends on the ratio \\(r(u)\\). Its effect on the current loss decays with the elapsed intrinsic time \\(T-u\\). The offsets of one keep the power-law terms finite at time zero. All seven parameters are fitted to loss over a finite training window, and the baseline is inferred from that fit. The amplitudes of the noise source and the baseline can differ.

In [Figure](#training-clock-animation), all seven parameters come from an unrestricted fit to the fixed-batch 8-1-1 trajectory. The paper also reports a separate fit that fixes \\(q_{\mathcal K}=1\\) and estimates six parameters. The opening prediction and the 300M point on the map both use the unrestricted fit. Feeding in the WSD schedule changes the history of noise injection while carrying the fitted forcing and memory responses forward. The resulting prediction follows the measured WSD loss after the fork. The held-out trajectory thus tests the very fit whose two exponents locate the 300M run in [Figure](#phase-explorer).
{: #prediction-takeaway}

### What happens if decay starts at a different checkpoint?
{: #why-loss-drops-when-learning-rate-falls}

The three baseline 124M points come from plain-SGD fits over 2.5B tokens. The checkpoint series in the same diagram lets us ask what changes when we apply the intervention earlier or later. In the experiment below, we train 124M nanoGPT on OpenWebText with SGD and Adam and compare four 8-1-1 branches against each optimizer’s constant-LR trunk.

<figure class="checkpoint-decay research-interactive-figure" id="checkpoint-decay" data-checkpoint-decay data-source="./assets/data/checkpoint-decay.json?v=20261126" data-adam-source="./assets/data/checkpoint-decay-adam.json?v=20261201" data-lang="en">
  <div class="checkpoint-decay__fallback"><img src="./assets/images/checkpoint-decay-static.svg" width="780" height="480" alt="SGD validation loss and learning rate for four 8-1-1 branches of a 124M nanoGPT trained on OpenWebText."></div>
  <div class="checkpoint-decay__interactive" hidden></div>
  <figcaption><strong>Learning-rate decay changes loss at different training stages.</strong> We trained a 124M nanoGPT on OpenWebText with SGD and Adam. Each optimizer branches from its own constant-LR run at the same four token counts. Select a checkpoint to compare the two optimizers’ losses after the learning rate drops.</figcaption>
</figure>

<details markdown="1">
<summary>Experiment details</summary>

Both runs use the same initialization, training tokens, batch size of 16, and validation set of 1,024 contexts. The peak learning rates for SGD and Adam are 0.1 and 0.0003, respectively. The four branches start at 0.65B, 1.30B, 2.60B, and 5.20B tokens. The 8-1-1 schedule divides training into three phases lasting 80%, 10%, and 10% of the full run, with target learning rates of 1, 1/√10, and 1/10 times the peak. The lower panel of [Figure](#checkpoint-decay) shows the mean learning rate actually used in each phase. When both optimizers are selected, the vertical axis shows each phase’s learning rate divided by that optimizer’s peak.

The overview starts at 0.4B tokens. The solid marker shows the measured branch loss. The hollow marker shows the observation on the constant-learning-rate trajectory nearest the cursor. Both constant-learning-rate runs end at 5.20B tokens. The drop since the fork is the loss at the fork minus the current branch loss. [SGD data and token grid](./assets/data/checkpoint-decay.json) · [Adam data on the same grid](./assets/data/checkpoint-decay-adam.json).

</details>

The next panel uses the late Adam branch from this checkpoint experiment as its default fit. Choose a schedule to see how its predicted total loss separates into forcing and accumulated memory. Changing a parameter shows which changes in the two components are visible in their sum.

<figure class="surrogate-parameters research-interactive-figure" id="surrogate-parameter-explorer" data-surrogate-parameters data-lang="en" data-src="./assets/data/surrogate-parameters.json?v=adam-h3-20k">
  <div class="surrogate-parameters__mount"></div>
  <figcaption><strong>Predicted loss under different learning-rate schedules.</strong> The default parameters come from the 124M OpenWebText Adam run in <a href="#checkpoint-decay">Figure</a>. Its 8-1-1 trajectory branches at 5.20B tokens and ends at 6.5B tokens. Fitting with \(A_0=0\) gives \(q_{\mathcal F}=0.370\) and \(q_{\mathcal K}=1.063\). The batch size is 16 and the default peak learning rate is \(3\times10^{-4}\). The upper panel shows the predicted total loss, forcing (including the floor), or accumulated memory under each ideal schedule. The lower panel shows the corresponding learning rate. Curves start at step 20,000, with memory accumulated from step 0. When parameters change in a single-schedule view, a dotted line shows the initial fit for comparison.</figcaption>
</figure>

## How precisely can we locate the LLM fits?
{: #why-does-the-memory-exponent-keep-landing-near-one}

Each point in [Figure](#phase-explorer) comes from a finite fitting window. The baseline 300M value \\(q_{\mathcal K}=0.989\\), for example, is only 0.011 from one. How much does a nearby choice change the fit once the other parameters can adjust? For each of the three baseline 124M datasets, we fix the memory exponent at a series of values, refit the other six parameters, and compare the post-fork 8-1-1 errors.

<figure class="qk-profile research-interactive-figure" id="qk-profile-explorer" data-qk-profile data-lang="en" data-src="./assets/data/qk-profiles-124m.json?v=near-one-005">
  <div class="qk-profile__mount"></div>
  <figcaption><strong>Sensitivity of the 8-1-1 fit to the memory exponent.</strong> Each orange curve shows the mean Huber loss on residuals in log validation cross-entropy over the 8-1-1 tail, including the checkpoint. Each curve is divided by its own minimum over the tested exponents.</figcaption>
</figure>

The 8-1-1 tail error is smallest at \\(q_{\mathcal K}=1.020,\,0.935,\,0.985\\) for OpenWebText, FineWeb, and peS2o, respectively. All three minima lie close to one.

<details markdown="1">

<summary><strong>How the fixed-exponent scan is evaluated</strong></summary>

The scan fixes \\(q_{\mathcal K}\\) on a grid from 0.4 to 1.6, with spacing 0.005 from 0.85 to 1.15 and 0.025 elsewhere. At each value, we minimize Huber loss on residuals in log validation cross-entropy over the original 8-1-1 fitting window. The Huber threshold is \\(10^{-3}\\), and each recorded evaluation has equal weight.

[Figure](#qk-profile-explorer) evaluates the 8-1-1 tail from the checkpoint onward, including the checkpoint itself. This is only part of the fitting window, so the minimum of the orange curve can differ from the minimum of the full fitting objective. For OpenWebText, FineWeb, and peS2o, respectively, the full-window grid minima are \\(1.015,\,0.950,\,0.995\\), and the orange tail-error minima are \\(1.020,\,0.935,\,0.985\\).

Dividing each curve by its own grid minimum shows how sensitive the fit on each dataset is to the chosen exponent. Absolute error levels across datasets cannot be read from these normalized curves.

The original three 124M fits each used multiple starts optimized with Huber loss, then selected the solution with the smallest sum of squared log residuals. The fixed-exponent scan selects solutions by Huber loss, so we report its grid minima separately. These comparisons measure surrogate fit over a finite training window. Independently measuring the kernel exponent would require a separate experiment.

</details>

The value \\(q_{\mathcal K}=1\\) marks the boundary between long and integrable memory. The fits place the effective memory exponent near that boundary. They leave open the true asymptotic LLM memory exponent and cannot uniquely identify the underlying data spectrum or target structure.

Two examples show how much the exponent can vary at nearly the same quality of fit. On the 300M full-run cosine trajectory, the free fit gives \\(q_{\mathcal K}=0.452\\) with validation CE RMSE 0.000646. Fixing the exponent at one and refitting raises RMSE only to 0.000662. The selected free-fit candidate reached the function-evaluation limit. This trajectory accommodates markedly different exponents.

The earliest Adam branch gives 0.999 with seven free parameters. On the same trajectory, fixing \\(A_0=0\\) and setting the upper bound of \\(A_1\\) to \\(10^5,10^6,10^7\\) yields \\(q_{\mathcal K}=2.557,0.990,0.887\\), respectively. Enable the fixed-\\(A_0=0\\) comparisons in [Figure](#phase-explorer) to inspect all 14 same-trajectory refits. “Other protocols” adds 30M corpus interventions and comparisons involving different fitting windows or amplitude bounds. For example, on the same larger-batch 300M WSD run, changing the noise-amplitude bounds moves the estimate from 20.473 to 0.300. The full view expands to show these coordinates.

The optimizer also matters. In the hybrid Muon experiments, short-run calibration led us to use \\(\sum_t\eta_t^2\\) and \\(B/\eta^2\\). For plain SGD, the corresponding quantities are \\(\sum_t\eta_t\\) and \\(B/\eta\\). The Muon coordinates are an empirical finding for those runs. Deriving universal coordinates for other optimizers remains outside the scope of our SGD theory.

We can also ask whether the same way of estimating the coordinates always puts a model near the boundary. On ImageNet-32, a ResNet-18 gives \\((q_{\mathcal F},q_{\mathcal K})=(0.533,1.440)\\), further inside \\(\mathrm{IM}_1\\). The comparisons below examine the token statistics of the three text corpora and the relation between the loss-based fit and the pixel spectrum of the image data.

<details markdown="1">
<summary>Supplementary experiment on token frequencies in the three training corpora</summary>

[Figure](#corpus-zipf-explorer) compares token frequencies in the three training corpora.

<figure class="corpus-zipf research-interactive-figure" id="corpus-zipf-explorer" data-corpus-zipf data-lang="en" data-src="./assets/data/corpus-zipf.json">
  <div class="corpus-zipf__mount"></div>
  <figcaption><strong>Token frequency versus rank on log–log axes.</strong> We count every GPT-2 token in each frozen 2.5B-token training corpus, including end-of-text markers. The dashed line shows a normalized 1/r reference drawn without fitting the counts.</figcaption>
</figure>

<details markdown="1">
<summary><strong>Token counts and the Zipf reference</strong></summary>

We count all 2,500,000,256 token positions in each of the frozen training corpora for OpenWebText, FineWeb sample-10BT, and peS2o V2 s2orc. Frequency is the count divided by this total, including end-of-text tokens. We rank token types from the largest count to the smallest and omit types with zero counts from the log-scale plot.

The reference is \\(p(r)=1/(H_V r)\\), where \\(H_V=\sum_{j=1}^{V}1/j\\) and the GPT-2 vocabulary size is \\(V=50{,}257\\). The [count data and source hashes](./assets/data/corpus-zipf.json) identify the corpora. Token frequencies alone cannot determine the memory exponent \\(q_{\mathcal K}\\).

</details>

</details>

<details id="image-classification-and-pixel-spectrum" markdown="1">
<summary>Supplementary experiment on image-classification loss and the pixel spectrum</summary>

We also examine the ImageNet-32 experiment reported in the paper. We train a ResNet-18 with GroupNorm from random initialization using plain SGD. Fitting the seven-parameter surrogate using only 8-1-1 validation loss gives \\(q_{\mathcal F}\approx0.533\\) and \\(q_{\mathcal K}\approx1.440\\), placing the fit in \\(\mathrm{IM}_1\\). Memory in this surrogate decays faster than in the LLM fits with exponents near one. We then freeze the parameters and predict the WSD loss.

We compare the fitted memory exponent with the raw-pixel covariance spectrum of the same dataset in [Figure](#imagenet-evidence-explorer). For a class-balanced sample of 16,000 training images, the eigenvalues approximately follow \\(\lambda_j\propto j^{-p}\\) over ranks 16–256, with \\(p\approx1.318\\). The spectral model above weights each direction by its squared eigenvalue in the kernel, giving

$$
q_{\mathcal K}^{\mathrm{spec}}=2-\frac{1}{p}\approx1.241.
$$

<figure class="imagenet-evidence research-interactive-figure" id="imagenet-evidence-explorer" data-imagenet-evidence data-lang="en" data-src="./assets/data/imagenet-evidence.json">
  <div class="imagenet-evidence__mount"></div>
  <figcaption><strong>The ImageNet-32 loss fit and input spectrum used in the paper.</strong> The left panel shows measured validation cross-entropy and the 8-1-1 surrogate fit, with epochs 35–50 shown by default. The right panel shows the covariance spectrum of the centered raw pixels, normalized by the largest eigenvalue. The highlighted ranks are used to fit the spectral slope.</figcaption>
</figure>

Both estimates exceed one, on the integrable-memory side of the theoretical boundary. The spectrum-based estimate of \\(1.241\\) is lower than the loss-based estimate of \\(1.440\\). The former describes the input statistics, and the latter describes a fitted network response. The raw-pixel covariance provides only an indirect comparison with the trained ResNet’s effective memory kernel.

<details markdown="1">
<summary><strong>Image-classification setup and fitting procedure used in the paper</strong></summary>

**Training and measurement.** We train a ResNet-18 with a CIFAR-style stem and GroupNorm from random initialization on 1,281,167 ImageNet-32 training images across 1,000 classes. The batch size is 128, with plain SGD and zero momentum and weight decay. Training lasts 50 epochs. The learning rate is 0.01 for the first 40 epochs, \\(0.01/\sqrt{10}\\) for the next five, and 0.001 for the last five. Each measurement in [Figure](#imagenet-evidence-explorer) is the mean cross-entropy on the same 5,000 validation images, five per class. WSD shares the first 40 epochs and decreases the learning rate linearly from 0.01 to 0.001 over the final ten epochs.

**Fitting the loss.** We use the fit reported in the paper. Of the 10,000 recorded 8-1-1 measurements, we exclude the first 1,000, select 3,193 observations at equally spaced ranks from the rest of the shared prefix, and keep all 2,277 post-fork observations. This gives 5,470 fitting points. The fitting window starts at update 52,688, about epoch 5.264. We use the unsmoothed log cross-entropy residuals and minimize Huber loss with threshold \\(10^{-3}\\), giving each selected observation equal weight. The surrogate uses the full learning-rate and batch-size history from step zero. The full-training view includes observations before the fitting window. The default view shows epochs 35–50, as in the paper.

The fitted exponents are \\(q_{\mathcal F}=0.532638\\) and \\(q_{\mathcal K}=1.439739\\). The RMSE is 0.02668 nats per image on the selected fitting points and 0.006519 on the post-fork 8-1-1 tail. With all parameters frozen, the post-fork WSD prediction has an RMSE of 0.02033. The fit uses only 8-1-1 observations.

**Pixel covariance.** We take 16,000 class-balanced training images, divide the raw RGB values by 255, flatten each image into 3,072 coordinates, and center each coordinate before computing the covariance with normalization \\(1/N\\). We compute this spectrum without data augmentation. An ordinary least-squares fit of log eigenvalue against log rank over the prespecified ranks 16–256 gives \\(p=1.318016\\) and \\(R^2=0.99954\\). The other prespecified ranges, 8–128 and 32–512, give \\(p=1.285156\\) and \\(1.364180\\), respectively. The conversion \\(2-1/p\\) uses the squared-eigenvalue weighting in the spectral model’s kernel. The [plot data and source hashes](./assets/data/imagenet-evidence.json) document the fit used in the paper, the selected observations, and the spectrum calculation.

</details>

</details>

<details id="scaling-law-background" markdown="1">
<summary><strong>Background: scaling laws across models, data, and training recipes</strong></summary>

[Kaplan et al. (2020)](https://arxiv.org/html/2001.08361v1#S1.F1) observed power laws across compute, dataset size, and model size, as shown in [Figure](#scaling-law-overview).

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
  <figcaption><strong>Scaling laws across compute, dataset size, and model size.</strong> <a href="https://arxiv.org/html/2001.08361v1#S1.F1">Kaplan et al. (2020), Figure 1</a>.</figcaption>
</figure>

At a fixed compute budget, a larger model leaves fewer tokens for training. Chinchilla ([Hoffmann et al. (2022)](https://arxiv.org/html/2203.15556v1#S3.SS3)) captures this trade-off by fitting a **power law** for the final loss of a model with \\(N\\) parameters trained on \\(D\\) tokens:

$$
L(N,D)\approx L_\infty+\frac{A_N}{N^\alpha}+\frac{A_D}{D^\beta}.
$$

Here \\(L_\infty\\) is the fitted loss floor. The two excess-loss terms decay as power laws: \\(N^{-\alpha}\\) in model size and \\(D^{-\beta}\\) in training tokens, with fitted amplitudes \\(A_N,A_D\\) and exponents \\(\alpha,\beta\\).

Extending a fitted curve beyond the observed range is easy. Knowing when to trust it is harder. Models, data, and training recipes can all change these relationships, as the examples in [Figure](#scaling-frontier-triptych) illustrate.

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
  <div class="research-frontier-triptych__hint">Scroll sideways to view all three panels. Select a panel to enlarge it.</div>
  <figcaption><strong>Power-law fits across tasks and training recipes.</strong> (a) In synthetic MLP regression, the dashed line is the best-fitting power law. Cropped from <a href="https://www.opt-ml.org/papers/2024/paper78.pdf#page=6">Qiu et al. (2024), Figure 3(c)</a>. (b–c) Estimated optimal language-model loss as a function of compute. Open markers show the optimal-loss estimates and dashed lines show the extrapolations. Cropped from <a href="https://arxiv.org/pdf/2406.19146v4#page=28">Porian et al. (2024), Figure 19</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).</figcaption>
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
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 456" role="img" aria-label="Mircea et al., Figure 2: log–log loss curves and broken-power-law fits, with constant learning rate after warmup for the 14M–472M models." style="display:block;width:100%;height:330px;margin:0;">
          <image href="./assets/images/mircea-2025-constant-lr.svg" width="278.56315" height="411.96699" transform="translate(13.973956 16.79999)" />
        </svg>
      </a>
    </div>
    <div style="min-width:0;text-align:center;">
      <p style="margin:0 0 8px;font-size:0.85em;font-weight:600;">Warmup + cosine decay</p>
      <a href="https://arxiv.org/html/2506.05447v1#A3.SS3" aria-label="View Figure 29 and the learning-rate comparison in Mircea et al.">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 456" role="img" aria-label="Mircea et al., Figure 29: log–log loss curves and broken-power-law fits with cosine learning-rate decay; the 14M–472M models have steeper fitted late-training slopes." style="display:block;width:100%;height:330px;margin:0;">
          <image href="./assets/images/mircea-2025-cosine-lr.svg" width="216" height="360" transform="matrix(1.3333333333333333 0 0 1.25 2.4 1.5)" />
        </svg>
      </a>
    </div>
  </div>
  <figcaption><strong>Changing the schedule changes the fitted exponent.</strong> <a href="https://arxiv.org/html/2506.05447v1#A3.SS3">Mircea et al. (2025), Figures 2 and 29</a>.</figcaption>
</figure>

For the 144M model in [Figure](#learning-rate-scaling-exponents), cosine decay raises the fitted late-training exponent from **0.023 to 0.036**. The fitted slope depends on the model, the data, and the training schedule.

</details>

## From predicting a trajectory to understanding its place on the map
{: #from-explanation-to-prediction}

The same 300M fit produced two results we can check separately. Feeding it the WSD schedule gave a loss prediction we could compare point by point with the new trajectory. Placing its two fitted exponents on the random-feature phase diagram gave us a position we could compare with other training runs. These are the training responses on which the simple model and the language model align.

The simple model explains why \\(q_{\mathcal K}=1\\) is a special boundary. Baseline and checkpoint fits cluster around it across corpora, peak learning rates, and stages of training. The Muon and full-run cosine results, and the sensitivity to amplitude bounds, show where that observation can change. Introducing a controlled perturbation at different stages and tracking its effect on later loss would independently test what memory these fitted exponents capture.

## Paper, code, and further reading
{: #further-reading}

This article is based on [*From Spectra to Joint Schedules in LLM Pre-training: 3+3(+2) Scaling-Law Regimes*](https://arxiv.org/abs/2609.40148) by Yichen Wang, Fanghui Liu, and Yudong Chen. [Code and experiments](https://github.com/yichenblue/spectra-to-schedules-in-pretraining).

- [Paquette et al. (2024), *4+3 Phases of Compute-Optimal Neural Scaling Laws*](https://proceedings.neurips.cc/paper_files/paper/2024/hash/1dccfc3ee01871d05e33457c61037d59-Abstract-Conference.html). A solvable spectral model and its compute-optimal phase diagram.
- [Hu et al. (2024), *MiniCPM*](https://arxiv.org/abs/2404.06395). The loss response under WSD and learning-rate decay.
- [Smith et al. (2018), *Don’t Decay the Learning Rate, Increase the Batch Size*](https://arxiv.org/abs/1711.00489).
- [Li et al. (2025), *Functional Scaling Laws in Kernel Regression: Loss Dynamics and Learning Rate Schedules*](https://arxiv.org/abs/2509.19189).

For background, see [Kaplan et al. (2020)](https://arxiv.org/abs/2001.08361) and [Hoffmann et al. (2022)](https://arxiv.org/abs/2203.15556).
