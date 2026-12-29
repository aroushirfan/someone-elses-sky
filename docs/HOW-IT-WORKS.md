# How it works, and what is not perfect

## The stars
Each star has a place in 3D and a movement. The page moves the camera to another star and draws the sky again, so the view is right from anywhere. The close stars (331,312) come from the Gaia satellite. The bright far ones come from the older Hipparcos satellite.

* Distances of very far stars are uncertain. Where Hipparcos gives no useful distance, the star is placed at about 6,500 light years.
* The page draws stars up to about 330 light years completely, and past that only the brighter ones. So a sky seen from very far away (like from Betelgeuse) misses many stars.
* Dust between stars is ignored.
* The hills are imagined.

## Who can see Earth cross the Sun
A star counts when it is less than 0.264 degrees from the plane of Earth's orbit. The 2021 study by Lisa Kaltenegger and Jackie Faherty uses the same number.

### The question about the tipping orbit
The plane of Earth's orbit slowly tips, because the other planets pull on it. In 5,000 years it moves by about 0.6 degrees. That is more than the whole width of the strip.

| Same Gaia stars, same 10,000 years | Stars |
|---|---|
| The published list | 2,034 |
| My code, orbit held still | the same 2,034 stars, and years that differ by about 1 |
| My code, orbit tipping | 3,675 |

1,962 stars are in both lists. 72 are only in the published one.

What was checked: the tilt agrees with JPL Horizons (NASA) within 0.002 degrees for the years 503 BC, 4500 and 7000. `python -m evals.compare_with_study` repeats the comparison.

What was **not** checked: no astronomer has looked at this. The method text of the study does not mention the tipping, but something could have been missed or misunderstood. It is a question, not a discovery. Today's stars are almost the same either way.

## The public page
GitHub Pages only serves plain files, so nothing runs behind the page there. The telescope numbers are counted in the browser (`web/telescope.js`), and a test checks that they match `sky/telescope.py`. The aliens show saved answers from `data/exam.json`. After a new exam, run `python -m sky.saved` to update that file.

## The telescope
The six worlds were made with NASA's Planetary Spectrum Generator. The telescope code then counts how much light would arrive, and how much noise comes with it.

* It is a kind telescope. The noise is only from counting light, with no faults in the camera.
* The cover that hides the Sun lets through one part in 10 billion. No telescope today can do that.
* When a gas is measured, all other gases are treated as known. In real life they get mixed up, so real observers need more time.
* The air of each world is simple, with the same mix at every height, apart from water and ozone.
* The young Earth is a model from ideas in research papers. Nobody knows exactly how its air was.

## The crew
Four questions to a small free AI model. The Keeper picks what to measure. The Finder says why it could be alive. The Doubter says why not. The Keeper decides.

They only get numbers from the telescope code, and they are never told which planet it is. The code does not let them say "alive" without at least one real mark of oxygen, ozone or methane.

### Results so far (one try for each world, so not a real average)

| World | Truth | First version | Second version |
|---|---|---|---|
| Earth today | alive | cannot tell | **alive** |
| Earth 3 billion years ago | alive | cannot tell | cannot tell |
| Venus, above its clouds | dead | cannot tell | **dead** |
| A big Mars | dead | cannot tell | **dead** |
| A dead world full of oxygen | dead | cannot tell | alive, which is WRONG |
| A cold world with methane | dead | cannot tell | cannot tell |

The first crew spent its nights badly and never dared to answer. The second one is told how many more nights a weak mark needs, and may use at most 12 nights at once.

Fixed rules without AI got 1,191 of 1,200 tries right. The rules were written by someone who knew the six worlds, so that is not a fair race. But for this job alone, AI is not needed.
