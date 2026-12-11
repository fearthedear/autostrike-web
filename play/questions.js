(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.AutoStrikeFlightData = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /**
   * Verified golf estimation question bank.
   * Types:
   *  - "number": log-ratio scoring (standard Jetish/Plain formula)
   *  - "year": linear year-difference scoring
   *
   * Each question has:
   *  - id: stable slug
   *  - category: display badge
   *  - type: "number" | "year"
   *  - prompt: concise question shown during the 30s timer
   *  - answer: numeric ground truth
   *  - unit: unit suffix displayed after the number (e.g. "yds", "ft", "mph", "$", "%", "years", "")
   *  - unitPosition: "prefix" | "suffix" (default "suffix")
   *  - placeholder: input hint (never reveals the answer)
   *  - min / max: reasonable validation bounds for typos
   *  - fact: short 1-sentence golf fact shown on reveal
   */
  const QUESTIONS = [
    // --- FAMOUS HOLES & YARDAGES ---
    {
      id: 'augusta-12-golden-bell',
      category: 'Iconic Holes',
      type: 'number',
      prompt: 'How many yards is the famous par-3 12th hole ("Golden Bell") at Augusta National?',
      answer: 155,
      unit: 'yds',
      placeholder: 'e.g. 160',
      fact: 'Despite being only 155 yards, swirling winds over Rae\'s Creek make Augusta\'s 12th one of the most treacherous holes in golf.'
    },
    {
      id: 'sawgrass-17-island',
      category: 'Iconic Holes',
      type: 'number',
      prompt: 'How many yards is the iconic island-green 17th hole at TPC Sawgrass?',
      answer: 137,
      unit: 'yds',
      placeholder: 'e.g. 140',
      fact: 'An estimated 100,000+ golf balls are retrieved from the water surrounding the 137-yard 17th at TPC Sawgrass every year.'
    },
    {
      id: 'pebble-beach-7',
      category: 'Iconic Holes',
      type: 'number',
      prompt: 'How many yards is the downhill oceanfront par-3 7th hole at Pebble Beach?',
      answer: 106,
      unit: 'yds',
      placeholder: 'e.g. 110',
      fact: 'At 106 yards, Pebble Beach\'s 7th is the shortest par 3 in major championship golf — players have hit everything from a sand wedge to a 3-iron into the wind.'
    },
    {
      id: 'st-andrews-17-road-hole',
      category: 'Iconic Holes',
      type: 'number',
      prompt: 'How many yards is the par-4 17th "Road Hole" at the Old Course at St Andrews (Open setup)?',
      answer: 495,
      unit: 'yds',
      placeholder: 'e.g. 470',
      fact: 'Playing at 495 yards with a blind tee shot over the Old Course Hotel and the infamous Road Hole Bunker, it routinely ranks as the toughest hole in Open history.'
    },
    {
      id: 'royal-troon-8-postage-stamp',
      category: 'Iconic Holes',
      type: 'number',
      prompt: 'How many yards is the par-3 8th "Postage Stamp" at Royal Troon?',
      answer: 123,
      unit: 'yds',
      placeholder: 'e.g. 130',
      fact: 'At 123 yards, the Postage Stamp is the shortest hole on the Open Championship rota, guarded by five deep coffin-like bunkers.'
    },
    {
      id: 'augusta-13-azalea',
      category: 'Iconic Holes',
      type: 'number',
      prompt: 'After the 2023 tee extension, how many yards is the par-5 13th ("Azalea") at Augusta National?',
      answer: 545,
      unit: 'yds',
      placeholder: 'e.g. 530',
      fact: 'Augusta National pushed the 13th tee back 35 yards in 2023, bringing Azalea from 510 to 545 yards.'
    },
    {
      id: 'st-andrews-18-valley-of-sin',
      category: 'Iconic Holes',
      type: 'number',
      prompt: 'How many yards is the finishing par-4 18th hole at the Old Course at St Andrews?',
      answer: 357,
      unit: 'yds',
      placeholder: 'e.g. 380',
      fact: 'At 357 yards with the Swilcan Bridge and Valley of Sin, the 18th at St Andrews is one of the most drivable finishing holes in major golf.'
    },
    {
      id: 'augusta-total-yardage',
      category: 'Courses',
      type: 'number',
      prompt: 'What is the total championship yardage of Augusta National Golf Club (2024 Masters setup)?',
      answer: 7555,
      unit: 'yds',
      placeholder: 'e.g. 7400',
      fact: 'Augusta National stretched to 7,555 yards in 2024 — nearly 600 yards longer than when Tiger Woods won by 12 shots in 1997.'
    },
    {
      id: 'bethpage-black-yardage',
      category: 'Courses',
      type: 'number',
      prompt: 'What is the championship yardage of Bethpage Black (par 71)?',
      answer: 7468,
      unit: 'yds',
      placeholder: 'e.g. 7400',
      fact: 'Bethpage Black measures 7,468 yards from the tips and famously greets golfers with a warning sign: "Highly Difficult Course — Recommended Only for Highly Skilled Golfers."'
    },
    {
      id: 'whistling-straits-bunkers',
      category: 'Courses',
      type: 'number',
      prompt: 'Approximately how many bunkers are on the Straits Course at Whistling Straits?',
      answer: 1012,
      unit: 'bunkers',
      placeholder: 'e.g. 500',
      fact: 'Pete Dye sculpted over 1,012 bunkers along Lake Michigan — so many that every sandy area is treated as a bunker under local PGA Championship rules.'
    },
    {
      id: 'oakmont-bunkers',
      category: 'Courses',
      type: 'number',
      prompt: 'Approximately how many bunkers are on Oakmont Country Club (including the famous Church Pews)?',
      answer: 175,
      unit: 'bunkers',
      placeholder: 'e.g. 150',
      fact: 'Oakmont features around 175 deep bunkers, headlined by the 100-yard-long Church Pews bunker between the 3rd and 4th fairways.'
    },
    {
      id: 'oldest-golf-course-holes',
      category: 'Golf History',
      type: 'number',
      prompt: 'Before St Andrews standardized golf at 18 holes in 1764, how many holes did a round on the Old Course have?',
      answer: 22,
      unit: 'holes',
      placeholder: 'e.g. 20',
      fact: 'St Andrews originally had 11 holes played out and back (22 total) until the Society of St Andrews Golfers combined four short holes into two in 1764.'
    },

    // --- EQUIPMENT & RULES ---
    {
      id: 'golf-ball-weight-grams',
      category: 'Rules & Gear',
      type: 'number',
      prompt: 'What is the maximum legal weight of a golf ball in grams under USGA/R&A rules?',
      answer: 45.93,
      unit: 'g',
      placeholder: 'e.g. 46',
      fact: 'A conforming golf ball cannot weigh more than 1.620 ounces (45.93 grams).'
    },
    {
      id: 'golf-ball-diameter-mm',
      category: 'Rules & Gear',
      type: 'number',
      prompt: 'What is the minimum legal diameter of a golf ball in millimeters?',
      answer: 42.67,
      unit: 'mm',
      placeholder: 'e.g. 42.7',
      fact: 'USGA and R&A rules set the minimum ball diameter at 1.680 inches (42.67 mm) — the smaller 1.62-inch British ball was retired in 1990.'
    },
    {
      id: 'golf-cup-diameter-mm',
      category: 'Rules & Gear',
      type: 'number',
      prompt: 'What is the official diameter of a golf hole (cup) in millimeters?',
      answer: 108,
      unit: 'mm',
      placeholder: 'e.g. 108',
      fact: 'A regulation golf cup is 4.25 inches (108 mm) wide, standardized by the R&A in 1891 based on a drainpipe cutter used at Musselburgh Links.'
    },
    {
      id: 'golf-cup-depth-mm',
      category: 'Rules & Gear',
      type: 'number',
      prompt: 'What is the minimum regulation depth of a golf hole (cup) in millimeters?',
      answer: 101.6,
      unit: 'mm',
      placeholder: 'e.g. 100',
      fact: 'The Rules of Golf require every hole to be at least 4 inches (101.6 mm) deep.'
    },
    {
      id: 'golf-ball-dimples-prov1',
      category: 'Rules & Gear',
      type: 'number',
      prompt: 'How many dimples are on a modern Titleist Pro V1 golf ball?',
      answer: 388,
      unit: 'dimples',
      placeholder: 'e.g. 350',
      fact: 'Titleist\'s modern Pro V1 uses a spherically-tiled 388 tetrahedral dimple design (while the Pro V1x uses 348).'
    },
    {
      id: 'driver-max-cc',
      category: 'Rules & Gear',
      type: 'number',
      prompt: 'What is the maximum legal clubhead volume for a driver in cubic centimeters (cc)?',
      answer: 460,
      unit: 'cc',
      placeholder: 'e.g. 460',
      fact: 'The USGA and R&A capped driver head volume at 460 cc (plus a 10 cc manufacturing tolerance) in 2004.'
    },
    {
      id: 'driver-max-length-inches',
      category: 'Rules & Gear',
      type: 'number',
      prompt: 'What is the maximum legal length of a driver (non-putter club) in inches under standard Rules of Golf?',
      answer: 48,
      unit: 'in',
      placeholder: 'e.g. 48',
      fact: 'Standard rules cap non-putter clubs at 48 inches, though PGA Tour events adopt a Model Local Rule limiting drivers to 46 inches.'
    },
    {
      id: 'max-clubs-in-bag',
      category: 'Rules & Gear',
      type: 'number',
      prompt: 'What is the maximum number of clubs a golfer is allowed to carry in their bag?',
      answer: 14,
      unit: 'clubs',
      placeholder: 'e.g. 14',
      fact: 'The 14-club limit was introduced by the USGA in 1938 after pros started carrying 20+ clubs in massive bags.'
    },
    {
      id: 'lost-ball-search-minutes',
      category: 'Rules & Gear',
      type: 'number',
      prompt: 'Under the current Rules of Golf, how many minutes do you have to search for a lost ball?',
      answer: 3,
      unit: 'min',
      placeholder: 'e.g. 3',
      fact: 'In the 2019 Rules overhaul, the USGA and R&A cut the lost-ball search time from 5 minutes down to 3 minutes to improve pace of play.'
    },
    {
      id: 'flagstick-standard-height-ft',
      category: 'Rules & Gear',
      type: 'number',
      prompt: 'How tall is a standard regulation golf flagstick in feet?',
      answer: 7,
      unit: 'ft',
      placeholder: 'e.g. 7',
      fact: 'Standard USGA flagsticks are 7 feet (2.13 m) tall, though some courses use 8-foot pins on elevated greens.'
    },

    // --- PGA TOUR & PRO STATS ---
    {
      id: 'pga-tour-avg-drive-2024',
      category: 'Tour Stats',
      type: 'number',
      prompt: 'What was the PGA Tour average driving distance in yards in 2024?',
      answer: 300.6,
      unit: 'yds',
      placeholder: 'e.g. 300',
      fact: 'The 2024 PGA Tour average driving distance crossed the 300-yard mark at 300.6 yards — up from ~260 yards in 1990.'
    },
    {
      id: 'pga-tour-avg-clubhead-speed',
      category: 'Tour Stats',
      type: 'number',
      prompt: 'What is the average PGA Tour driver clubhead speed in mph?',
      answer: 115,
      unit: 'mph',
      placeholder: 'e.g. 115',
      fact: 'The average PGA Tour pro swings driver around 115 mph, producing ~172 mph ball speed (versus ~93 mph for the average male amateur).'
    },
    {
      id: 'world-long-drive-record-yds',
      category: 'Tour Stats',
      type: 'number',
      prompt: 'How many yards was Mike Austin\'s famous Guinness-recognized longest drive in competition (1974)?',
      answer: 515,
      unit: 'yds',
      placeholder: 'e.g. 480',
      fact: 'At age 64 with a persimmon driver and a 35 mph tailwind in Las Vegas, Mike Austin drove the 450-yard 5th hole and rolled 65 yards past the green for 515 yards.'
    },
    {
      id: 'pga-tour-make-pct-8ft',
      category: 'Tour Stats',
      type: 'number',
      prompt: 'On the PGA Tour, what percentage of putts are made from 8 feet?',
      answer: 50,
      unit: '%',
      placeholder: 'e.g. 50',
      fact: 'Eight feet is the famous 50/50 line on the PGA Tour — even the best putters in the world miss half their 8-footers.'
    },
    {
      id: 'pga-tour-make-pct-20ft',
      category: 'Tour Stats',
      type: 'number',
      prompt: 'On the PGA Tour, roughly what percentage of putts are made from 20 feet?',
      answer: 15,
      unit: '%',
      placeholder: 'e.g. 18',
      fact: 'From 20 feet, PGA Tour pros convert only about 15% of putts — proving that lag putting is where scores are saved.'
    },
    {
      id: 'pga-tour-avg-7iron-carry',
      category: 'Tour Stats',
      type: 'number',
      prompt: 'What is the TrackMan PGA Tour average 7-iron carry distance in yards?',
      answer: 176,
      unit: 'yds',
      placeholder: 'e.g. 175',
      fact: 'PGA Tour players average 176 yards of carry with a 7-iron at ~92 mph clubhead speed and ~7,100 rpm of spin.'
    },
    {
      id: 'lpga-avg-7iron-carry',
      category: 'Tour Stats',
      type: 'number',
      prompt: 'What is the TrackMan LPGA Tour average 7-iron carry distance in yards?',
      answer: 141,
      unit: 'yds',
      placeholder: 'e.g. 145',
      fact: 'LPGA Tour pros average 141 yards of carry with a 7-iron, with remarkably tight dispersion and ~6,700 rpm of spin.'
    },
    {
      id: 'amateur-avg-handicap-male-usga',
      category: 'Amateur Golf',
      type: 'number',
      prompt: 'What is the average USGA Handicap Index for male golfers?',
      answer: 14.2,
      unit: '',
      placeholder: 'e.g. 15',
      fact: 'According to USGA data, the average male Handicap Index hovers around 14.2 (and 27.5 for female golfers).'
    },
    {
      id: 'hole-in-one-odds-amateur',
      category: 'Amateur Golf',
      type: 'number',
      prompt: 'What are the widely cited odds (1 in X) of an average amateur golfer making a hole-in-one on a par 3?',
      answer: 12500,
      unit: '',
      placeholder: 'e.g. 12000',
      fact: 'The National Hole-in-One Registry puts amateur ace odds at roughly 1 in 12,500 (versus ~1 in 2,500 for tour pros).'
    },
    {
      id: 'avg-golf-courses-worldwide',
      category: 'Global Golf',
      type: 'number',
      prompt: 'Approximately how many golf courses exist worldwide (R&A / National Golf Foundation)?',
      answer: 39000,
      unit: 'courses',
      placeholder: 'e.g. 35000',
      fact: 'There are roughly 39,000 golf courses worldwide across 200+ countries — with over 40% located in the United States.'
    },
    {
      id: 'avg-golf-courses-usa',
      category: 'Global Golf',
      type: 'number',
      prompt: 'Approximately how many golf courses are in the United States?',
      answer: 16000,
      unit: 'courses',
      placeholder: 'e.g. 15000',
      fact: 'The US has around 16,000 golf courses — more than the next five countries combined (Japan, UK, Canada, Australia, Germany).'
    },

    // --- MAJORS, RECORDS & PRIZE MONEY ---
    {
      id: 'jack-nicklaus-majors',
      category: 'Majors & Records',
      type: 'number',
      prompt: 'How many men\'s major championships did Jack Nicklaus win?',
      answer: 18,
      unit: 'majors',
      placeholder: 'e.g. 18',
      fact: 'Jack Nicklaus won 18 professional majors — and remarkably finished runner-up in 19 more.'
    },
    {
      id: 'tiger-woods-pga-wins',
      category: 'Majors & Records',
      type: 'number',
      prompt: 'How many official PGA Tour wins does Tiger Woods have (tied with Sam Snead)?',
      answer: 82,
      unit: 'wins',
      placeholder: 'e.g. 82',
      fact: 'Tiger Woods tied Sam Snead\'s all-time PGA Tour record of 82 wins at the 2019 Zozo Championship in Japan.'
    },
    {
      id: 'tiger-consecutive-cuts',
      category: 'Majors & Records',
      type: 'number',
      prompt: 'How many consecutive PGA Tour cuts did Tiger Woods make during his all-time record streak (1998–2005)?',
      answer: 142,
      unit: 'cuts',
      placeholder: 'e.g. 120',
      fact: 'Tiger Woods made 142 straight PGA Tour cuts over seven years — the second-longest streak (Byron Nelson) is 113.'
    },
    {
      id: 'lowest-pga-tour-round',
      category: 'Majors & Records',
      type: 'number',
      prompt: 'What is the lowest 18-hole score ever shot in an official PGA Tour event (Jim Furyk, 2016)?',
      answer: 58,
      unit: 'strokes',
      placeholder: 'e.g. 58',
      fact: 'Jim Furyk carded a 12-under 58 in the final round of the 2016 Travelers Championship — the only 58 in PGA Tour history.'
    },
    {
      id: 'masters-2024-winner-purse',
      category: 'Majors & Records',
      type: 'number',
      prompt: 'How much prize money (in USD) did Scottie Scheffler earn for winning the 2024 Masters?',
      answer: 3600000,
      unit: '$',
      unitPosition: 'prefix',
      placeholder: 'e.g. 3500000',
      fact: 'The 2024 Masters purse hit $20 million, with $3.6 million going to champion Scottie Scheffler.'
    },
    {
      id: 'pimento-cheese-sandwich-price',
      category: 'Majors & Records',
      type: 'number',
      prompt: 'How much does a famous Pimento Cheese sandwich cost at the Masters (in USD)?',
      answer: 1.5,
      unit: '$',
      unitPosition: 'prefix',
      placeholder: 'e.g. 1.50',
      fact: 'Augusta National has kept the Pimento Cheese and Egg Salad sandwiches at $1.50 for over two decades.'
    },
    {
      id: 'us-open-lowest-72-hole',
      category: 'Majors & Records',
      type: 'number',
      prompt: 'What is the lowest 72-hole total score in U.S. Open history (Rory McIlroy, 2011 & Brooks Koepka, 2017)?',
      answer: 268,
      unit: 'strokes',
      placeholder: 'e.g. 270',
      fact: 'Rory McIlroy\'s 268 (-16) at Congressional in 2011 set the U.S. Open 72-hole scoring record.'
    },
    {
      id: 'ryder-cup-points-to-win',
      category: 'Majors & Records',
      type: 'number',
      prompt: 'How many total points are contested across the three days of a modern Ryder Cup?',
      answer: 28,
      unit: 'points',
      placeholder: 'e.g. 28',
      fact: 'With 28 points available (8 foursomes, 8 fourballs, 12 singles), a challenger needs 14.5 points to win the cup outright.'
    },
    {
      id: 'annika-sorenstam-lpga-wins',
      category: 'Majors & Records',
      type: 'number',
      prompt: 'How many official LPGA Tour titles did Annika Sörenstam win?',
      answer: 72,
      unit: 'wins',
      placeholder: 'e.g. 70',
      fact: 'Annika Sörenstam won 72 LPGA events including 10 majors, and shot the LPGA\'s only 59 in 2001.'
    },

    // --- GOLF HISTORY YEARS (LINEAR YEAR SCORING) ---
    {
      id: 'year-first-open-championship',
      category: 'Golf History',
      type: 'year',
      prompt: 'In what year was the very first Open Championship played at Prestwick Golf Club?',
      answer: 1860,
      unit: '',
      placeholder: 'e.g. 1860',
      fact: 'Eight professionals competed over three rounds of Prestwick\'s 12-hole course in 1860; Willie Park Sr. won the Challenge Belt.'
    },
    {
      id: 'year-first-masters',
      category: 'Golf History',
      type: 'year',
      prompt: 'In what year was the first Masters Tournament played at Augusta National?',
      answer: 1934,
      unit: '',
      placeholder: 'e.g. 1934',
      fact: 'Originally called the Augusta National Invitation Tournament, the inaugural 1934 event was won by Horton Smith.'
    },
    {
      id: 'year-tiger-first-masters',
      category: 'Golf History',
      type: 'year',
      prompt: 'In what year did a 21-year-old Tiger Woods win his first Masters by 12 strokes?',
      answer: 1997,
      unit: '',
      placeholder: 'e.g. 1997',
      fact: 'Tiger\'s 18-under 270 in 1997 shattered the Masters scoring record and sparked a global golf boom.'
    },
    {
      id: 'year-first-ryder-cup',
      category: 'Golf History',
      type: 'year',
      prompt: 'In what year was the first official Ryder Cup played (at Worcester Country Club)?',
      answer: 1927,
      unit: '',
      placeholder: 'e.g. 1927',
      fact: 'The United States defeated Great Britain 9.5 to 2.5 in the inaugural 1927 Ryder Cup.'
    },
    {
      id: 'year-golf-returns-olympics',
      category: 'Golf History',
      type: 'year',
      prompt: 'In what year did golf return to the Summer Olympics after a 112-year absence?',
      answer: 2016,
      unit: '',
      placeholder: 'e.g. 2016',
      fact: 'Golf returned at the 2016 Rio Games, where Justin Rose and Inbee Park captured gold medals.'
    },
    {
      id: 'year-alan-shepard-moon-shot',
      category: 'Golf History',
      type: 'year',
      prompt: 'In what year did astronaut Alan Shepard hit two golf balls on the Moon during Apollo 14?',
      answer: 1971,
      unit: '',
      placeholder: 'e.g. 1971',
      fact: 'On February 6, 1971, Alan Shepard attached a Wilson 6-iron head to a lunar sample scoop and famously declared his second shot went "miles and miles and miles."'
    },
    {
      id: 'year-jack-nicklaus-1986-masters',
      category: 'Golf History',
      type: 'year',
      prompt: 'In what year did a 46-year-old Jack Nicklaus win his 6th and final Masters?',
      answer: 1986,
      unit: '',
      placeholder: 'e.g. 1986',
      fact: 'Nicklaus shot 30 on the back nine on Sunday in 1986 to become the oldest Masters champion in history.'
    },
    {
      id: 'year-pro-v1-launch',
      category: 'Golf History',
      type: 'year',
      prompt: 'In what year did Titleist debut the Pro V1 golf ball on the PGA Tour?',
      answer: 2000,
      unit: '',
      placeholder: 'e.g. 2000',
      fact: 'At the 2000 Invensys Classic in Las Vegas, 47 players immediately switched to the Pro V1 and Billy Andrade won with it that week.'
    },
    {
      id: 'year-usga-founded',
      category: 'Golf History',
      type: 'year',
      prompt: 'In what year was the United States Golf Association (USGA) founded?',
      answer: 1894,
      unit: '',
      placeholder: 'e.g. 1894',
      fact: 'Five founding clubs met in New York City in December 1894 to form the USGA and establish a single national championship.'
    },
    {
      id: 'year-tiger-comeback-masters',
      category: 'Golf History',
      type: 'year',
      prompt: 'In what year did Tiger Woods complete his iconic comeback to win his 5th Green Jacket?',
      answer: 2019,
      unit: '',
      placeholder: 'e.g. 2019',
      fact: 'Eleven years after his previous major victory, Tiger Woods won the 2019 Masters at age 43.'
    },

    // --- MORE GOLF NUMBERS & FUN FACTS ---
    {
      id: 'stimpmeter-masters-speed',
      category: 'Courses',
      type: 'number',
      prompt: 'Roughly how fast (in feet on the Stimpmeter) do Augusta National greens roll during Masters Sunday?',
      answer: 14,
      unit: 'ft',
      placeholder: 'e.g. 13',
      fact: 'Augusta\'s greens typically run 13.5 to 14.5 on the Stimpmeter — compared to 8–10 at a typical public course.'
    },
    {
      id: 'steps-in-18-hole-walk',
      category: 'Fitness & Walk',
      type: 'number',
      prompt: 'Approximately how many steps does a golfer take walking an 18-hole round?',
      answer: 11500,
      unit: 'steps',
      placeholder: 'e.g. 11000',
      fact: 'Walking 18 holes covers roughly 5 to 6 miles (11,000–12,000 steps) and burns over 1,200 calories.'
    },
    {
      id: 'golf-ball-launch-angle-driver',
      category: 'Tour Stats',
      type: 'number',
      prompt: 'What is the PGA Tour average driver launch angle in degrees?',
      answer: 10.9,
      unit: '°',
      placeholder: 'e.g. 11',
      fact: 'PGA Tour players average a 10.9° launch angle with driver and ~2,550 rpm of backspin.'
    },
    {
      id: 'green-jacket-color-pantone',
      category: 'Courses',
      type: 'number',
      prompt: 'How many acres does Augusta National Golf Club span?',
      answer: 365,
      unit: 'acres',
      placeholder: 'e.g. 300',
      fact: 'Augusta National sits on roughly 365 acres — originally the Fruitland Nurseries indigo plantation.'
    }
  ];

  return { QUESTIONS };
}));
