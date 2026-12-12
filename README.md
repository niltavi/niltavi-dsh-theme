<div align="center">

<img src="docs/assets/icon/favicon.svg" width="112" height="112" alt="niltavi-dsh-theme" />

# niltavi-dsh-theme

*Niltavi colours for the DeepSeek Harness client*

[For agents](docs/en/for-agents.md) · [Niltavi UI](https://ui.niltavi.com/)

</div>

---

niltavi-dsh-theme is a DeepSeek Harness plugin bundle that repaints the client in the Niltavi palette: warm paper and ink in light mode, deep throat blue in dark mode, with niltava blue for focus and primary actions. It follows the system appearance, so there is nothing to choose in settings.

The bundle uses the client's own theme API. It overrides the `--dsw-*` design tokens through `ctx.theme.overrideTokens` and leaves layout, components, and behaviour alone. Every colour is mapped from the stock theme into the nearest Niltavi family by hue and lightness, so new surfaces in a client update usually pick up sensible colours without changes here. On macOS the translucent sidebar becomes a solid paper or throat panel.

Install it into the desktop profile, then restart DeepSeek Harness:

```sh
git clone https://git.yarinz.com/yarin-zhang/niltavi-dsh-theme.git
dsh plugin --profile desktop add ./niltavi-dsh-theme
```

To remove it, run `dsh plugin --profile desktop remove niltavi-dsh-theme`.

It is built for DeepSeek Harness 0.2.2-rc.5 up to 0.3. The screenshots use the sample workspace and scripted model in `demo/`, and `npm run screenshots` regenerates them.

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/session-dark.png" />
  <img src="docs/assets/screenshots/session-light.png" alt="DeepSeek Harness with the Niltavi theme: a paper-coloured sidebar lists the trail-journal workspace and three sessions, and the open session shows a word-count table and a JavaScript snippet for a reading-time badge." />
</picture>

<br />
<br />

<div>
<a href="docs/en/for-agents.md">For agents</a>
<a href="https://niltavi.com/">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/niltavi-logo-dark.svg" />
  <img align="right" src="docs/assets/niltavi-logo-light.svg" width="72" height="26" alt="niltavi" />
</picture>
</a>
</div>
