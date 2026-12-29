# Someone Else's Sky

**Try it here: https://aroushirfan.github.io/someone-elses-sky/**

People always ask if aliens exist. This turns it around. **If they do, could they find us?**

![A red sunset on an imagined planet, with our Sun circled in the sky](docs/landing.png)

![A postcard from the star Vega](docs/postcard.png)

Pick a star, fly there past 427,667 real stars, turn around and look for home. Five small steps then show

* where our Sun is in their sky
* which year of Earth they see tonight
* if they can notice Earth
* how big a telescope they need to tell that we are alive
* what three AI aliens think, when they get only a little light and nobody tells them it is Earth

You can save a postcard from every star you visit.

![The stars that are in the right place to see us, as red dots](docs/which-stars.png)

## Run it on your computer
The website above shows saved answers from the aliens. On your own computer they can answer live. You need [Python](https://www.python.org/downloads/) and Windows. Open PowerShell in this folder and paste these lines one by one.

```powershell
py -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.\start.cmd
```

It opens http://127.0.0.1:4350. Almost everything works without a key. Only the three AI aliens need one. Make a file called `.env` and write `LLM_API_KEY=` followed by a free [Groq](https://console.groq.com) key.

## Are the aliens any good?
We gave them six planets without telling the names. They got 3 right, were not sure about 2, and got 1 wrong. A dead planet with lots of oxygen tricked them.

## Is it finished?
The website works. What is left:
- Stop the aliens from being tricked by oxygen.
- Ask an astronomer about one thing. Scientists made a list of 2,034 stars that can see Earth pass the Sun. When I also count that Earth's path slowly tilts, I get 3,675. Nobody has checked this yet, so it is a question and not a fact.

More for developers is in [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md).

## Thanks to
* Gaia Catalogue of Nearby Stars (Gaia Collaboration, Smart et al. 2021), ESA Gaia, through the GAVO data centre
* Hipparcos catalogue, new reduction (van Leeuwen 2007), through VizieR
* NASA Exoplanet Archive, NASA Planetary Spectrum Generator, JPL Horizons
* HYG star database for star names, by David Nash, CC BY-SA 4.0
* Stellarium modern sky culture for constellation lines, CC BY-SA 4.0
* Kaltenegger and Faherty, *Past, present and future stars that can see Earth as a transiting exoplanet*, Nature 594, 505 (2021)
* Fonts Schibsted Grotesk and Reenie Beanie, Open Font License

`data/sky.json` mixes in the CC BY-SA sources, so that file is CC BY-SA 4.0 too.

Built in December 2026 with Claude Code.
