# Someone Else's Sky

People always ask if aliens exist. This turns it around. **If they do, could they find us?**

![A red sunset on an imagined planet, with our Sun circled in the sky](docs/landing.png)

Pick a star, fly there past 427,667 real stars, turn around and look for home. Five small steps then show

* where our Sun is in their sky
* which year of Earth they see tonight
* if they can notice Earth
* how big a telescope they need to tell that we are alive
* what three AI aliens think, when they get only a little light and nobody tells them it is Earth

![The stars that are in the right place to see us, as red dots](docs/which-stars.png)

## Start it
Double click `start.cmd`, or run

```
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m sky.app
```

and open http://127.0.0.1:4350. It runs only on this computer. The sky needs no key. The AI crew needs a free Groq key in a file called `.env`, as `LLM_API_KEY=...`

## Check it
```
.venv\Scripts\python -m pytest                     tests, about 10 seconds, no AI used
.venv\Scripts\python -m evals.exam rules           the blind test without AI
.venv\Scripts\python -m evals.exam ai earth 2      the blind test with the AI crew, one world
.venv\Scripts\python -m evals.compare_with_study   compares with the published list
```
The comparison needs the raw star lists in `data/raw`, which are too big to keep here.

## Read more
[How it works, and what is not perfect](docs/HOW-IT-WORKS.md)

## Thanks to
* Gaia Catalogue of Nearby Stars (Gaia Collaboration, Smart et al. 2021), ESA Gaia, through the GAVO data centre
* Hipparcos catalogue, new reduction (van Leeuwen 2007), through VizieR
* NASA Exoplanet Archive, NASA Planetary Spectrum Generator, JPL Horizons
* HYG star database for star names, by David Nash, CC BY-SA 4.0
* Stellarium modern sky culture for constellation lines, CC BY-SA 4.0
* Kaltenegger and Faherty, *Past, present and future stars that can see Earth as a transiting exoplanet*, Nature 594, 505 (2021)
* Fonts Schibsted Grotesk and Reenie Beanie, Open Font License

`data/sky.json` mixes in the CC BY-SA sources, so that file is CC BY-SA 4.0 too.
