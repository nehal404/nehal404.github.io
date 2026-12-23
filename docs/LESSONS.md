# What I learned building this

Not everything, just the things that really cost me time.

**The free AI runs out fast.**
One message to Halo used more than half of what the free plan allows in a minute, so two visitors at once
could already hit the limit. Now there is a backup model with a daily spending limit. If that fails too, Halo shows
a design he drew before. Nobody should land on an error.

**Don't let the AI do the maths, or keep the rules.**
It will happily invent "you'll save 12 hours", and it forgets rules when a conversation gets long. So the
numbers are calculated in code, and so are the rules that matter. For example, Halo can't send me a message
until the visitor really says yes.

**One IP address is not one person.**
I limited visitors by IP, then realised a whole office or mobile network can share one. A single person could
use up everyone's turn. Now each browser gets its own limit, with a bigger one for the network behind it.

**It worked on my laptop. Online, it was black.**
The 3D cabinet was fine until I opened the real site and jumped to it quickly. It never started drawing.
Test the live version, and test it like someone in a hurry.

**Ask for Egyptian Arabic by name.**
If you only say "Arabic", you get a news presenter.

**Say things once.**
I had an awards section, project cards and small demos, all telling the same stories as the cabinet. I
deleted them. The site got shorter, and better.
