# Learning and measuring

These scripts made `model.js` and the numbers in the README. You need Node.js, and Python with Pillow, numpy and scikit-learn.

```
curl -L -o ds.zip https://ndownloader.figshare.com/articles/22022540/versions/3
unzip -d data/raw ds.zip
python prepare.py data                                         # smaller photos, and boxes turned back where needed
node extract.js data/gt.json data/im data/s1                   # numbers per spot
python train.py 1 data                                         # first forest
node extract.js data/gt.json data/im data/s2 data/folds1.json
python train.py 2 data                                         # second forest
node model.js data                                             # writes ../model.js
node check.js data/gt.json data/im data                        # the table in the README, about 4 minutes
```

In 57 of the 369 photos the boxes are turned by 90, 180 or 270 degrees compared with the photo. `prepare.py` tries all four and keeps the one in which the boxes hold something lighter than their surroundings.
