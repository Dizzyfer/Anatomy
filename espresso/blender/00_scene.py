# The Fig40 scene: its own scene and collection, metric units. Nothing outside it is touched.
from _lib import *
sc = scene(); col()
sc.render.engine = "CYCLES"
result = report()
