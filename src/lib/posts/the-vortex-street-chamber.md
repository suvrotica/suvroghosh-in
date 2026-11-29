---
title: "The Vortex Street Chamber"
seoTitle: "The Vortex Street Chamber | Interactive 2D Navier–Stokes Fluid & Vortex Shedding Lab"
description: "Explore why a smooth stream breaks into alternating Kármán vortices behind a stone, and what breaks when you switch off incompressibility."
date: "2026-11-29"
dateModified: "2026-11-29"
category: "Visualizations"
tags:
  - "fluid dynamics"
  - "Navier-Stokes"
  - "Kármán vortex street"
  - "vorticity"
  - "Reynolds number"
  - "Strouhal number"
  - "incompressibility"
  - "Helmholtz-Hodge projection"
  - "scientific computing"
  - "interactive simulation"
pinnedTags:
  - "fluid dynamics"
  - "Navier-Stokes"
  - "Kármán vortex street"
  - "vorticity"
  - "Reynolds number"
  - "Strouhal number"
  - "incompressibility"
  - "Helmholtz-Hodge projection"
  - "scientific computing"
  - "interactive simulation"
thumbnail: "/images/visualizations/the-vortex-street-chamber/social.png"
thumbnailAlt: "Computed Vortex Street Chamber instrument comparing a periodic Re = 180 Kármán vortex street in cyan and amber dye streaks alongside a pressure-projection-off run with tracer pile-up at the cylinder nose and a live wake-probe oscillogram."
color: "#38BDF8"
author: "Suvro Ghosh"
readingTime: "11 min read"
inPlainEnglish: "As a fluid flows past a stone, friction at the surface rolls the boundary layers into swirling vorticity. At low Reynolds numbers viscosity smooths those swirls back into symmetry, but past a critical threshold inertia sheds an alternating Kármán vortex street—and disabling incompressibility removes the pressure waves that steer the stream around the obstacle at all."
keyTerms:
  - "Incompressible Navier-Stokes equations"
  - "Reynolds number"
  - "Kármán vortex street"
  - "Strouhal number"
  - "Vorticity"
  - "Helmholtz-Hodge projection"
  - "Staggered MAC grid"
  - "MacCormack advection"
  - "No-slip boundary condition"
faq:
  - question: "Why does a smooth stream break into alternating swirls behind a cylinder?"
    answer: "Friction along the cylinder surface slows fluid at the wall to zero while fluid further out keeps moving, generating thin sheets of opposite-signed vorticity on the top and bottom shoulders. When the Reynolds number crosses a critical threshold, inertia outpaces viscous damping and the symmetric wake loses stability, peeling off alternating clockwise and counter-clockwise vortices called a Kármán vortex street."
  - question: "What happens in a fluid simulation when you turn off incompressibility?"
    answer: "Turning off Helmholtz-Hodge pressure projection removes the divergence-free constraint on velocity. Without the pressure gradient that builds at the obstacle nose to deflect incoming flow sideways, velocity vectors slam into the solid face, divergence jumps by roughly three orders of magnitude, and passive tracer particles compress into a dense pile-up against the front of the stone."
  - question: "What is the Strouhal number measured at the wake probe?"
    answer: "The Strouhal number St = fD/U is a dimensionless ratio comparing the vortex shedding frequency f multiplied by the obstacle diameter D against the oncoming flow speed U. Across a broad laminar-shedding range around a circular cylinder, St stays close to 0.19 to 0.21; in this chamber's Re = 180 run, the wake probe measures St ≈ 0.196."
  - question: "Why does the solver use a staggered MAC grid and second-order advection?"
    answer: "Placing pressure at cell centers and velocities on cell faces prevents checkerboard pressure artifacts and keeps discrete divergence near zero. Pairing that staggered grid with second-order MacCormack advection avoids the heavy numerical viscosity of first-order upwind schemes, which would otherwise smother Kármán vortex shedding at moderate Reynolds numbers."
  - question: "What are the physical limits of this 2D browser simulation?"
    answer: "The chamber solves 2D laminar-to-transitional incompressible flow on a 160 by 68 finite channel rather than full 3D turbulence with vortex stretching and a Kolmogorov energy cascade. Finite channel walls, discrete advection dissipation, and a fixed Poisson iteration budget also introduce small quantitative offsets compared with an unbounded physical wind tunnel."
published: true
mediaReviewed: true
interactiveFirst: true
immersiveLead: true
---

<script>
	import VortexStreetInstrument from '$lib/components/visualizations/the-vortex-street-chamber/VortexStreetInstrument.svelte';
</script>

<VortexStreetInstrument />

<TTS />

Drop a smooth river stone into a steady creek and watch the water behind it. When the current creeps lazily, the stream parts around the stone and closes quietly behind it as if nothing happened. Speed the water up—or make the fluid thinner—and the wake snaps out of symmetry: an orderly parade of alternating left-handed and right-handed eddies peels off the shoulders of the stone and marches downstream.

The same rhythmic wake makes telephone wires hum in a stiff wind, snaps flags in a breeze, and forces marine engineers to wrap helical strakes around tall chimneys and undersea cables. Yet behind the spectacle sits a quieter, stranger question: **why does the oncoming water know to curve around the stone before ever touching it?**

The laboratory above solves the **2D incompressible Navier–Stokes equations** live on a $160 \times 68$ staggered grid so you can test both halves of that question directly—by dialing the **Reynolds number**, toggling **momentum advection**, and even shutting off **incompressibility** altogether to watch what breaks.

## 1. One Dimensionless Ratio, Three Distinct Wakes

Fluid motion around an obstacle of diameter $D$ in an oncoming stream of speed $U$ and kinematic viscosity $\nu$ is governed by the ratio of inertial forces (which carry momentum forward and amplify swirls) to viscous forces (which smear velocity differences out):

$$
Re = \frac{U D}{\nu}.
$$

Step through the first three worked regimes in the top bar while keeping all diagnostic scales fixed:

1. **Smooth Laminar Stream ($Re \approx 6$, $U = 0.40$, $\nu = 0.80$).** Viscosity dominates every shear layer. Switch to the **Vorticity $\omega$** view and notice that cyan (counter-clockwise) and orange (clockwise) vorticity stay tightly wrapped around the cylinder surface and fade immediately downstream. At the wake probe, cross-stream velocity $v(t)$ flattens to an amplitude under $0.003$, so the amplitude-gated Strouhal readout stays cleanly silent (`—`).
2. **Twin Attached Eddies ($Re \approx 24$, $U = 0.48$, $\nu = 0.24$).** Raising $Re$ lets inertia pull the boundary layers slightly off the rear shoulders of the stone, rolling them into two counter-rotating recirculation bubbles pinned right behind the cylinder. Look closely at **Vorticity $\omega$** and the **Wake Probe** trace: the twin eddies are unmistakable, yet the wake remains mirror-symmetric and steady (`St = —`).
3. **Kármán Vortex Street ($Re \approx 180$, $U = 0.60$, $\nu = 0.040$).** Beyond the critical Hopf bifurcation threshold (around $Re_c \approx 47$ in an unbounded cylinder wake), mirror symmetry becomes unstable. Any microscopic cross-stream ripple grows until the upper and lower shear layers take turns curling across the centerline and pinching each other off. In this chamber's deterministic $Re = 180$ run, the wake probe settles into a vigorous oscillation ($A_{\text{pp}} \approx 0.95$) with shedding frequency $f \approx 0.0098\text{ t}^{-1}$ and **Strouhal number**:

$$
St = \frac{f D}{U} \approx 0.196,
$$

landing right beside the classic experimental circular-cylinder band ($St \approx 0.19\text{–}0.21$ in the laminar shedding regime reviewed by Williamson, 1996).

Switch the diagnostic view to **Pressure $p$** while the vortex street is running. You can read two distinct physical stories on the same fixed scale: a glowing amber **high-pressure stagnation cap** pushing back on the front nose of the stone, and a procession of deep cobalt **low-pressure cores** riding down the channel inside the center of every shed vortex.

## 2. Turning Off Incompressibility: Why Pressure Is an Instantaneous Messenger

Now click the fourth worked regime—**Projection Off**—or flip the **Pressure Projection ($\nabla \cdot \mathbf{u} = 0$)** switch directly from **ON** to **OFF** while watching the **Dye & Tracers** view and **Velocity Vectors**.

Immediately, three things happen at once:

- The divergence residual $\max |\nabla \cdot \mathbf{u}|$ jumps from roughly $3.4 \times 10^{-4}$ to $5.8 \times 10^{-1}$—more than **three orders of magnitude larger**.
- The alternating vortex street collapses, and the **Wake Probe** trace drops dead flat (`St = —`).
- Hundreds of passive **Lagrangian tracer particles** stop curving around the shoulders and ram straight into the obstacle, packing into a dense luminous wedge against the windward nose (in our deterministic comparison, the windward nose box jumps from **4 tracers** when projection is active to **136 tracers** when it is disabled).

Why? In an incompressible fluid, volume cannot be crushed. Mathematically, that single physical rule is written as the divergence-free constraint:

$$
\nabla \cdot \mathbf{u} = \frac{\partial u}{\partial x} + \frac{\partial v}{\partial y} = 0.
$$

Because fluid cannot pile up inside the cell right ahead of the stone, **pressure** instantaneously adjusts across the entire channel by solving an elliptic Poisson equation. High pressure builds on the front face of the stone, and its gradient $-\nabla p$ decelerates oncoming fluid along the centerline while accelerating fluid sideways around the top and bottom shoulders. Turn pressure projection off and you strip the fluid of its ability to negotiate with solid boundaries ahead of impact.

## 3. Isolating Inertia: What Happens Without Momentum Advection?

Before moving on, leave **Pressure Projection ON** at $Re = 180$ and flip **Momentum Advection ($(\mathbf{u} \cdot \nabla)\mathbf{u}$)** to **OFF**.

Even at low viscosity ($\nu = 0.040$), removing the nonlinear self-transport term $(\mathbf{u} \cdot \nabla)\mathbf{u}$ turns the Navier–Stokes equation back into the linear unsteady **Stokes equation**. Pressure still keeps the flow strictly incompressible ($\max |\nabla \cdot \mathbf{u}| \approx 1.7 \times 10^{-4}$) and parts the streamlines gracefully around the stone, yet vortex shedding vanishes completely ($A_{\text{pp}} < 0.001$, `St = —`).

That one toggle isolates the two halves of the story:
- **Incompressibility ($\nabla \cdot \mathbf{u} = 0$)** steers the fluid smoothly around the obstacle.
- **Nonlinear advection ($(\mathbf{u} \cdot \nabla)\mathbf{u}$)** coupled with **boundary-layer shear** is what destabilizes the wake and rolls it into alternating swirls.

## 4. Inside the Solver: Three Operator-Splitting Steps on a Staggered MAC Grid

The 2D incompressible Navier–Stokes momentum equation with unit density reads:

$$
\frac{\partial \mathbf{u}}{\partial t} + (\mathbf{u} \cdot \nabla)\mathbf{u} = -\nabla p + \nu \nabla^2 \mathbf{u}, \qquad \nabla \cdot \mathbf{u} = 0.
$$

Following Alexandre Chorin's projection method (1968) on Francis Harlow and Eddie Welch's **Marker-and-Cell (MAC)** staggered lattice (1965), each time step $\Delta t$ splits the update into three clean stages in pure TypeScript:

1. **Advection ($\mathbf{u}^n \to \mathbf{u}^{\star}$).** Velocity components and dual-band passive dye ribbons are transported with **second-order MacCormack advection** (RK2 midpoint backtracing followed by a reverse error-correction pass and local min/max clamping, as formalized by Selle et al., 2008). Why not use plain first-order semi-Lagrangian or upwind advection as in simple graphics demos? First-order schemes add massive artificial numerical viscosity that smothers Kármán vortex shedding even at high nominal $Re$. Second-order clamped MacCormack preserves crisp vortex cores while remaining unconditionally stable.
2. **Implicit Viscous Diffusion ($\mathbf{u}^{\star} \to \mathbf{u}^{\dagger}$).** Rather than risking explicit diffusion blow-up at high viscosity ($Re \approx 6$), the solver resolves $(I - \nu \Delta t \nabla^2)\mathbf{u}^{\dagger} = \mathbf{u}^{\star}$ via Red-Black Gauss–Seidel iterations while holding all solid obstacle faces strictly at $\mathbf{u} = \mathbf{0}$ (the **no-slip** condition that injects boundary-layer vorticity into the stream).
3. **Helmholtz–Hodge Pressure Projection ($\mathbf{u}^{\dagger} \to \mathbf{u}^{n+1}$).** On the MAC grid, pressure $p_{i,j}$ lives at cell centers while horizontal velocity $u_{i,j}$ sits on vertical cell faces and vertical velocity $v_{i,j}$ sits on horizontal cell faces. That staggering eliminates collocated pressure checkerboarding so the discrete divergence $\nabla \cdot \mathbf{u}^{\dagger}$ feeds directly into the Poisson system

$$
\nabla^2 p = \nabla \cdot \mathbf{u}^{\dagger}, \qquad \mathbf{u}^{n+1} = \mathbf{u}^{\dagger} - \nabla p,
$$

solved with warm-started Red-Black Successive Over-Relaxation (SOR) under homogeneous Neumann conditions ($\partial p / \partial n = 0$) on solid walls and a Dirichlet gauge pin ($p = 0$) at the right outflow.

## 5. Experiments to Try Yourself

Once the main mechanisms click, try pushing the geometry beyond a single round stone:

- **Tilted Foil:** Switch the obstacle to **Tilted Foil** and open the **Pressure $p$** layer. Notice the asymmetric high-pressure belly underneath the tilted leading edge versus the low-pressure suction zone across the top surface—the pressure differential that generates aerodynamic lift—together with skewed vortex shedding off the trailing edge.
- **Dual Cylinders:** Switch to **Dual Cylinders** to watch two neighboring wakes interact and couple their shedding rhythms.
- **Move the Wake Probe:** Select **Move Probe** in the Canvas Tool dock and drag the crosshair upstream right behind the stone, out into the free stream near the top wall, or far downstream. Watch how the peak-to-peak amplitude $A_{\text{pp}}$ collapses outside the wake shear corridor while the shedding frequency $f$ stays locked across the wake.
- **Sketch a Splitter Plate:** In the **Kármán Vortex Street** preset, choose **Paint Solid** and draw a thin horizontal tail extending directly behind the cylinder along the centerline. Watch how physically blocking the upper and lower shear layers from talking to each other suppresses vortex shedding—a classic fluid-mechanics drag-reduction trick!

## 6. Honest Physical and Numerical Caveats

An interactive browser laboratory earns trust by stating clearly where the model ends:

- **Strictly two-dimensional physics:** Real flows at high Reynolds numbers are three-dimensional. In 3D, vortex tubes can stretch and tilt, transferring energy down to ever smaller scales in a turbulent Kolmogorov cascade (and making global 3D smoothness one of mathematics' most famous open problems—explored separately in [The Million-Dollar Equation](/blog/science/the-million-dollar-equation)). A 2D solver cannot reproduce 3D vortex stretching or transition to 3D turbulence.
- **Discrete grid dissipation & solver tolerances:** Even with second-order MacCormack advection, a $160 \times 68$ lattice introduces modest numerical dissipation and stair-stepped obstacle edges on curved shapes, while a finite 52-iteration SOR budget leaves a small divergence floor around $10^{-4}$ rather than machine epsilon.
- **Finite channel boundaries:** The top and bottom free-slip walls sit $5.7$ cylinder diameters apart, creating slight blockage acceleration compared with an infinite open river, and the zero-gradient right outlet can reflect weak pressure ripples when large vortices exit.
- **Fixed scales by design:** Every colormap, vector arrow length, and wake-probe axis is pinned to a fixed scale so comparing $Re = 6$, $Re = 24$, $Re = 180$, and Projection-Off reflects true physical differences rather than silent auto-normalization.

---

### Sources & Further Reading

- Alexandre Joel Chorin, [*Numerical Solution of the Navier–Stokes Equations*](https://doi.org/10.1090/S0025-5718-1968-0242392-2), *Mathematics of Computation* 22 (1968), pp. 745–762 — foundational projection method splitting advection/diffusion from divergence-free pressure projection.
- Francis H. Harlow and J. Eddie Welch, [*Numerical Calculation of Time-Dependent Viscous Incompressible Flow of Fluid with Free Surface*](https://doi.org/10.1063/1.1761178), *Physics of Fluids* 8 (1965), pp. 2182–2189 — origin of the staggered Marker-and-Cell (MAC) grid.
- Jos Stam, [*Stable Fluids*](https://doi.org/10.1145/311535.311548), *Proceedings of SIGGRAPH 1999*, pp. 121–128 — unconditional stability for real-time interactive incompressible fluid solvers.
- Andrew Selle, Ronald Fedkiw, ByungMoon Kim, Yingjie Liu, and Jarek Rossignac, [*An Unconditionally Stable MacCormack Method*](https://doi.org/10.1007/s10915-007-9166-4), *Journal of Scientific Computing* 35 (2008), pp. 350–371 — clamped second-order semi-Lagrangian advection preserving crisp vorticity.
- C. H. K. Williamson, [*Vortex Dynamics in the Cylinder Wake*](https://doi.org/10.1146/annurev.fl.28.010196.002401), *Annual Review of Fluid Mechanics* 28 (1996), pp. 477–539 — experimental Strouhal–Reynolds scaling and wake bifurcation regimes.

### Related Writing & Interactive Laboratories

- [The Million-Dollar Equation: AI, Troubled Waters, and a Very Human Mess](/blog/science/the-million-dollar-equation) — why proving smooth global solutions for the 3D Navier–Stokes equations remains one of mathematics' Millennium Prize Problems.
- [The Room That Remembers Every Clap](/blog/visualizations/the-room-that-remembers-every-clap) — a live 2D FDTD wave chamber solving the linear scalar acoustic wave PDE with Chladni sand nodes and room convolution audio.
- [The Chemistry That Draws Without a Hand: A Reaction–Diffusion Atlas](/blog/visualizations/reaction-diffusion-atlas) — parabolic pattern-forming PDEs where diffusion and reaction sculpt spots and labyrinths.
- [The Predator–Prey Loom](/blog/visualizations/the-predator-prey-loom) — Hopf bifurcations and limit cycles in coupled nonlinear dynamical systems.

<style>
	:global(.article-prose .math-display) {
		max-width: 100%;
		overflow-x: auto;
		overflow-y: hidden;
		overscroll-behavior-inline: contain;
		-webkit-overflow-scrolling: touch;
	}
</style>
