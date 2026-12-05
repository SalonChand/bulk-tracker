// BulkUp — static data: foods (approximate values per portion) and the 4-day program.

// kcal, p (protein g), c (carbs g), f (fat g) — all per ONE portion as described.
export const FOODS = [
  // Protein-first foods
  { id: 'egg', name: 'Egg', portion: '1 whole', kcal: 72, p: 6.3, c: 0.4, f: 4.8, group: 'Protein' },
  { id: 'chicken-curry', name: 'Chicken curry', portion: '100 g meat', kcal: 190, p: 27, c: 2, f: 8, group: 'Protein' },
  { id: 'chicken-breast', name: 'Chicken breast (cooked)', portion: '100 g', kcal: 165, p: 31, c: 0, f: 3.6, group: 'Protein' },
  { id: 'buff-curry', name: 'Buff / mutton curry', portion: '100 g meat', kcal: 220, p: 25, c: 2, f: 12, group: 'Protein' },
  { id: 'fish-curry', name: 'Fish curry', portion: '100 g fish', kcal: 180, p: 22, c: 3, f: 9, group: 'Protein' },
  { id: 'paneer', name: 'Paneer', portion: '100 g', kcal: 265, p: 18, c: 3, f: 20, group: 'Protein' },
  { id: 'bhatmas', name: 'Bhatmas (roasted soybean)', portion: '30 g handful', kcal: 135, p: 11, c: 9, f: 6, group: 'Protein' },
  { id: 'dahi', name: 'Dahi (curd)', portion: '200 g bowl', kcal: 130, p: 7, c: 10, f: 7, group: 'Protein' },
  { id: 'milk', name: 'Milk (whole)', portion: '250 ml glass', kcal: 150, p: 8, c: 12, f: 8, group: 'Protein' },
  { id: 'whey', name: 'Whey protein', portion: '1 scoop (30 g)', kcal: 120, p: 24, c: 3, f: 1.5, group: 'Protein' },

  // Dal bhat & meals
  { id: 'rice', name: 'Rice (bhat)', portion: '1 plate (250 g cooked)', kcal: 325, p: 6.5, c: 70, f: 0.7, group: 'Meals' },
  { id: 'dal', name: 'Dal', portion: '1 bowl', kcal: 180, p: 9, c: 26, f: 4, group: 'Meals' },
  { id: 'tarkari', name: 'Tarkari (mixed veg)', portion: '1 bowl', kcal: 120, p: 3, c: 14, f: 6, group: 'Meals' },
  { id: 'aloo', name: 'Aloo tarkari', portion: '1 bowl', kcal: 180, p: 3, c: 25, f: 8, group: 'Meals' },
  { id: 'chana', name: 'Chana (cooked)', portion: '1 bowl', kcal: 270, p: 14.5, c: 45, f: 4, group: 'Meals' },
  { id: 'rajma', name: 'Rajma (cooked)', portion: '1 bowl', kcal: 215, p: 15, c: 38, f: 1, group: 'Meals' },
  { id: 'roti', name: 'Roti', portion: '1 medium', kcal: 120, p: 3.5, c: 20, f: 3, group: 'Meals' },
  { id: 'momo', name: 'Chicken / buff momo', portion: '10 pieces', kcal: 400, p: 22, c: 45, f: 14, group: 'Meals' },
  { id: 'thukpa', name: 'Thukpa', portion: '1 bowl', kcal: 350, p: 15, c: 50, f: 9, group: 'Meals' },
  { id: 'chiura', name: 'Chiura (beaten rice)', portion: '50 g', kcal: 175, p: 3.3, c: 38, f: 0.6, group: 'Meals' },
  { id: 'oats', name: 'Oats', portion: '40 g dry', kcal: 150, p: 5, c: 27, f: 2.8, group: 'Meals' },
  { id: 'sel-roti', name: 'Sel roti', portion: '1 piece', kcal: 200, p: 3, c: 30, f: 8, group: 'Meals' },

  // Snacks & extras
  { id: 'gainer', name: 'Homemade gainer shake', portion: 'milk 500 ml + 2 bananas + 2 tbsp PB + 40 g oats', kcal: 850, p: 31, c: 111, f: 36, group: 'Snacks' },
  { id: 'banana', name: 'Banana', portion: '1 medium', kcal: 105, p: 1.3, c: 27, f: 0.4, group: 'Snacks' },
  { id: 'apple', name: 'Apple', portion: '1 medium', kcal: 95, p: 0.5, c: 25, f: 0.3, group: 'Snacks' },
  { id: 'peanuts', name: 'Peanuts', portion: '30 g', kcal: 170, p: 7.7, c: 4.8, f: 14.8, group: 'Snacks' },
  { id: 'pb', name: 'Peanut butter', portion: '1 tbsp', kcal: 95, p: 4, c: 3, f: 8, group: 'Snacks' },
  { id: 'ghee', name: 'Ghee', portion: '1 tsp', kcal: 45, p: 0, c: 0, f: 5, group: 'Snacks' },
  { id: 'chiya', name: 'Milk tea (chiya)', portion: '1 cup', kcal: 70, p: 2, c: 10, f: 2, group: 'Snacks' },
  { id: 'biscuits', name: 'Biscuits', portion: '4 pieces', kcal: 120, p: 2, c: 20, f: 4, group: 'Snacks' },
];

// inc = suggested weight jump (kg) once the top of the rep range is hit on every set.
// rest = suggested rest in seconds.
const C = (name, sets, lo, hi, inc, rest = 150) => ({ name, sets, lo, hi, inc, rest });
const I = (name, sets, lo, hi, inc = 2, rest = 90) => ({ name, sets, lo, hi, inc, rest });

export const PROGRAM = [
  {
    id: 'upper-a', name: 'Upper A', exercises: [
      C('Barbell bench press', 3, 6, 8, 2.5),
      C('Chest-supported or barbell row', 3, 8, 10, 2.5),
      C('Overhead press', 3, 6, 10, 2.5),
      I('Lat pulldown', 3, 10, 12, 2.5),
      I('Lateral raise', 3, 12, 15, 1),
      I('Triceps pushdown', 2, 10, 15, 2.5),
      I('Dumbbell curl', 2, 10, 15, 1),
    ],
  },
  {
    id: 'lower-a', name: 'Lower A', exercises: [
      C('Back squat', 3, 5, 8, 5, 180),
      C('Romanian deadlift', 3, 8, 10, 5),
      C('Leg press', 2, 10, 12, 10),
      I('Lying leg curl', 3, 10, 12, 2.5),
      I('Standing calf raise', 3, 10, 15, 5),
      I('Plank or cable crunch', 2, 10, 20, 0, 60),
    ],
  },
  {
    id: 'upper-b', name: 'Upper B', exercises: [
      C('Incline dumbbell press', 3, 8, 10, 2),
      C('Pull-ups (assisted if needed)', 3, 6, 10, 2.5),
      I('Seated cable row', 3, 10, 12, 2.5),
      I('Dumbbell shoulder press', 2, 8, 12, 2),
      I('Lateral raise', 3, 12, 20, 1),
      I('Rear-delt fly', 2, 15, 15, 1),
      I('Incline dumbbell curl', 2, 10, 15, 1),
      I('Overhead triceps extension', 2, 10, 15, 2.5),
    ],
  },
  {
    id: 'lower-b', name: 'Lower B', exercises: [
      C('Deadlift or hip thrust', 3, 5, 8, 5, 180),
      C('Bulgarian split squat', 3, 8, 12, 2),
      I('Leg extension', 3, 12, 15, 2.5),
      I('Seated leg curl', 3, 10, 12, 2.5),
      I('Seated calf raise', 3, 12, 20, 5),
      I('Hanging knee raise', 2, 10, 20, 0, 60),
    ],
  },
];

// Home (bodyweight) workouts. Each slot has a ladder of variations, easiest -> hardest (ids in home-exercises.js).
// unit: 'reps' or 'sec' (timed holds). def = default variation.
const H = (key, slot, options, def, sets, lo, hi, unit = 'reps', rest = 75, note = '') => ({ key, slot, options, def, sets, lo, hi, unit, rest, note });

export const HOME_PROGRAM = [
  {
    id: 'home-a', name: 'Home A', home: true, exercises: [
      H('push-main', 'Push-ups', ['Incline_Push-Up', 'Pushups', 'Push-Ups_With_Feet_Elevated', 'Plyo_Push-up', 'Single-Arm_Push-Up'], 'Pushups', 4, 8, 20, 'reps', 90),
      H('push-close', 'Triceps push-ups', ['Incline_Push-Up', 'Push-Ups_-_Close_Triceps_Position'], 'Push-Ups_-_Close_Triceps_Position', 3, 8, 15, 'reps', 90),
      H('situp', 'Sit-ups', ['Crunches', '3_4_Sit-Up', 'Sit-Up', 'Jackknife_Sit-Up', 'Frog_Sit-Ups'], 'Sit-Up', 3, 12, 20, 'reps', 60),
      H('plank-a', 'Plank', ['Plank'], 'Plank', 3, 30, 60, 'sec', 60),
      H('side-plank', 'Side plank', ['Side_Bridge', 'Push_Up_to_Side_Plank'], 'Side_Bridge', 2, 20, 45, 'sec', 45, 'Do each side; log the weaker side'),
    ],
  },
  {
    id: 'home-b', name: 'Home B', home: true, exercises: [
      H('push-b', 'Push-ups', ['Pushups', 'Push-Ups_With_Feet_Elevated', 'Plyo_Push-up', 'Single-Arm_Push-Up'], 'Push-Ups_With_Feet_Elevated', 4, 8, 20, 'reps', 90),
      H('push-wide', 'Wide push-ups', ['Push-Up_Wide', 'Clock_Push-Up'], 'Push-Up_Wide', 3, 8, 20, 'reps', 90),
      H('crunch', 'Crunches', ['Crunches', 'Cross-Body_Crunch', 'Reverse_Crunch', 'Tuck_Crunch'], 'Reverse_Crunch', 3, 12, 20, 'reps', 60),
      H('climbers', 'Mountain climbers', ['Mountain_Climbers'], 'Mountain_Climbers', 3, 20, 40, 'reps', 60, 'Each leg counts as 1 rep'),
      H('plank-b', 'Plank', ['Plank'], 'Plank', 3, 30, 60, 'sec', 60),
      H('flutter', 'Flutter kicks', ['Flutter_Kicks'], 'Flutter_Kicks', 2, 20, 40, 'reps', 45, 'Each leg counts as 1 rep'),
    ],
  },
];

// 7-day home split (bodyweight + backpack/water bottles). day = JS weekday (0 = Sunday).
// W(key, slot, options easiest->hardest, default, sets, lo, hi, unit, rest, note)
const W = (key, slot, options, def, sets, lo, hi, unit = 'reps', rest = 75, note = '') => ({ key, slot, options, def, sets, lo, hi, unit, rest, note });
const PUSH = ['Incline_Push-Up', 'Pushups', 'Push-Ups_With_Feet_Elevated', 'Plyo_Push-up', 'Single-Arm_Push-Up'];
const SQUAT = ['Bodyweight_Squat', 'Goblet_Squat', 'Freehand_Jump_Squat'];

export const WEEK = [
  { id: 'wk-sun', day: 0, name: 'Chest day', short: 'Chest', emoji: '💪', home: true, exercises: [
    W('sun-push', 'Push-ups', PUSH, 'Pushups', 4, 8, 20, 'reps', 90),
    W('sun-wide', 'Wide push-ups', ['Push-Up_Wide', 'Clock_Push-Up'], 'Push-Up_Wide', 3, 8, 20, 'reps', 90),
    W('sun-decline', 'Decline push-ups', ['Push-Ups_With_Feet_Elevated', 'Plyo_Push-up'], 'Push-Ups_With_Feet_Elevated', 3, 6, 15, 'reps', 90),
    W('sun-close', 'Close push-ups', ['Incline_Push-Up_Close-Grip', 'Push-Ups_-_Close_Triceps_Position'], 'Push-Ups_-_Close_Triceps_Position', 3, 8, 15, 'reps', 75),
    W('sun-squeeze', 'Chest squeeze', ['Isometric_Chest_Squeezes'], 'Isometric_Chest_Squeezes', 2, 20, 40, 'sec', 45, 'Press palms together hard'),
    W('sun-psp', 'Push-up to side plank', ['Push_Up_to_Side_Plank'], 'Push_Up_to_Side_Plank', 2, 6, 12, 'reps', 60),
  ] },
  { id: 'wk-mon', day: 1, name: 'Arms day', short: 'Arms', emoji: '🦾', home: true, exercises: [
    W('mon-curl', 'Biceps curl', ['Dumbbell_Bicep_Curl', 'Dumbbell_Alternate_Bicep_Curl'], 'Dumbbell_Bicep_Curl', 4, 10, 15, 'reps', 75),
    W('mon-hammer', 'Hammer curl', ['Hammer_Curls', 'Alternate_Hammer_Curl'], 'Hammer_Curls', 3, 10, 15, 'reps', 60),
    W('mon-conc', 'Concentration curl', ['Concentration_Curls'], 'Concentration_Curls', 2, 10, 15, 'reps', 60, 'Each arm'),
    W('mon-dips', 'Chair dips', ['Bench_Dips'], 'Bench_Dips', 3, 8, 20, 'reps', 75),
    W('mon-diamond', 'Diamond push-ups', ['Incline_Push-Up_Close-Grip', 'Push-Ups_-_Close_Triceps_Position', 'Body_Tricep_Press'], 'Push-Ups_-_Close_Triceps_Position', 3, 8, 15, 'reps', 75),
    W('mon-ext', 'Overhead extension', ['Standing_Towel_Triceps_Extension', 'Standing_Dumbbell_Triceps_Extension'], 'Standing_Dumbbell_Triceps_Extension', 3, 10, 15, 'reps', 60),
    W('mon-row', 'Table row', ['Inverted_Row', 'Chin-Up'], 'Inverted_Row', 3, 6, 12, 'reps', 90, 'Biceps + back'),
  ] },
  { id: 'wk-tue', day: 2, name: 'Abs day', short: 'Abs', emoji: '🔥', home: true, exercises: [
    W('tue-situp', 'Sit-ups', ['Crunches', '3_4_Sit-Up', 'Sit-Up', 'Jackknife_Sit-Up', 'Frog_Sit-Ups'], 'Sit-Up', 3, 12, 20, 'reps', 60),
    W('tue-rev', 'Reverse crunch', ['Reverse_Crunch', 'Tuck_Crunch', 'Bottoms_Up'], 'Reverse_Crunch', 3, 10, 20, 'reps', 60),
    W('tue-bike', 'Bicycle crunch', ['Cross-Body_Crunch', 'Air_Bike', 'Elbow_to_Knee'], 'Air_Bike', 3, 20, 40, 'reps', 60, 'Each side counts'),
    W('tue-twist', 'Russian twist', ['Russian_Twist'], 'Russian_Twist', 3, 20, 40, 'reps', 60, 'Hold a backpack to go harder'),
    W('tue-heel', 'Heel touches', ['Alternate_Heel_Touchers'], 'Alternate_Heel_Touchers', 2, 20, 40, 'reps', 45),
    W('tue-plank', 'Plank', ['Plank'], 'Plank', 3, 30, 60, 'sec', 60),
    W('tue-side', 'Side plank', ['Side_Bridge', 'Push_Up_to_Side_Plank'], 'Side_Bridge', 2, 20, 45, 'sec', 45, 'Each side; log the weaker one'),
    W('tue-bug', 'Dead bug', ['Dead_Bug'], 'Dead_Bug', 2, 10, 20, 'reps', 45),
  ] },
  { id: 'wk-wed', day: 3, name: 'Shoulder day', short: 'Shoulders', emoji: '🏔️', home: true, exercises: [
    W('wed-press', 'Overhead press', ['Dumbbell_Shoulder_Press', 'Standing_Dumbbell_Press', 'Handstand_Push-Ups'], 'Dumbbell_Shoulder_Press', 4, 8, 15, 'reps', 90),
    W('wed-lat', 'Lateral raise', ['Side_Lateral_Raise'], 'Side_Lateral_Raise', 4, 12, 20, 'reps', 60),
    W('wed-front', 'Front raise', ['Front_Dumbbell_Raise'], 'Front_Dumbbell_Raise', 3, 10, 15, 'reps', 60),
    W('wed-rear', 'Rear-delt fly', ['Reverse_Flyes', 'Seated_Bent-Over_Rear_Delt_Raise'], 'Reverse_Flyes', 3, 12, 20, 'reps', 60),
    W('wed-circles', 'Arm circles', ['Arm_Circles'], 'Arm_Circles', 2, 30, 60, 'sec', 45, 'Small fast circles, both directions'),
  ] },
  { id: 'wk-thu', day: 4, name: 'Leg day', short: 'Legs', emoji: '🦵', home: true, exercises: [
    W('thu-squat', 'Squats', SQUAT, 'Bodyweight_Squat', 4, 12, 25, 'reps', 90),
    W('thu-lunge', 'Lunges', ['Bodyweight_Walking_Lunge', 'Dumbbell_Lunges'], 'Bodyweight_Walking_Lunge', 3, 10, 20, 'reps', 75, 'Each leg counts'),
    W('thu-split', 'Split squat', ['Split_Squats'], 'Split_Squats', 3, 8, 15, 'reps', 75, 'Each leg'),
    W('thu-step', 'Step-ups', ['Step-up_with_Knee_Raise', 'Dumbbell_Step_Ups'], 'Step-up_with_Knee_Raise', 3, 10, 15, 'reps', 75, 'Each leg'),
    W('thu-calf', 'Calf raise', ['Standing_Dumbbell_Calf_Raise', 'Calf_Raise_On_A_Dumbbell'], 'Standing_Dumbbell_Calf_Raise', 4, 15, 25, 'reps', 45),
    W('thu-ham', 'Hamstring raise', ['Floor_Glute-Ham_Raise'], 'Floor_Glute-Ham_Raise', 3, 6, 12, 'reps', 90),
  ] },
  { id: 'wk-fri', day: 5, name: 'Glute day', short: 'Glutes', emoji: '🍑', home: true, exercises: [
    W('fri-bridge', 'Glute bridge', ['Butt_Lift_Bridge', 'Single_Leg_Glute_Bridge'], 'Butt_Lift_Bridge', 4, 12, 25, 'reps', 75, 'Squeeze 1 s at the top'),
    W('fri-kick', 'Glute kickback', ['Glute_Kickback'], 'Glute_Kickback', 3, 12, 20, 'reps', 60, 'Each leg'),
    W('fri-lift', 'Leg lift', ['Leg_Lift'], 'Leg_Lift', 3, 12, 20, 'reps', 60, 'Each leg'),
    W('fri-rlunge', 'Reverse lunge', ['Bodyweight_Walking_Lunge', 'Dumbbell_Rear_Lunge'], 'Dumbbell_Rear_Lunge', 3, 10, 15, 'reps', 75, 'Each leg'),
    W('fri-super', 'Superman', ['Superman'], 'Superman', 3, 10, 15, 'reps', 45),
    W('fri-flutter', 'Flutter kicks', ['Flutter_Kicks'], 'Flutter_Kicks', 2, 20, 40, 'reps', 45, 'Each leg counts'),
  ] },
  { id: 'wk-sat', day: 6, name: 'Full body', short: 'Full body', emoji: '⚡', home: true, exercises: [
    W('sat-push', 'Push-ups', PUSH, 'Pushups', 3, 8, 20, 'reps', 75),
    W('sat-squat', 'Squats', SQUAT, 'Bodyweight_Squat', 3, 12, 25, 'reps', 75),
    W('sat-row', 'Backpack row', ['Bent_Over_Two-Dumbbell_Row', 'One-Arm_Dumbbell_Row', 'Inverted_Row'], 'Bent_Over_Two-Dumbbell_Row', 3, 10, 15, 'reps', 75),
    W('sat-press', 'Overhead press', ['Dumbbell_Shoulder_Press', 'Standing_Dumbbell_Press', 'Handstand_Push-Ups'], 'Dumbbell_Shoulder_Press', 3, 8, 15, 'reps', 75),
    W('sat-bridge', 'Glute bridge', ['Butt_Lift_Bridge', 'Single_Leg_Glute_Bridge'], 'Butt_Lift_Bridge', 3, 12, 25, 'reps', 60),
    W('sat-plank', 'Plank', ['Plank'], 'Plank', 3, 30, 60, 'sec', 60),
    W('sat-climb', 'Mountain climbers', ['Mountain_Climbers'], 'Mountain_Climbers', 3, 20, 40, 'reps', 60, 'Each leg counts'),
  ] },
];

export const ACTIVITY = [
  { v: 1.375, label: 'Light (student / desk)' },
  { v: 1.55, label: 'Moderate (on your feet some)' },
  { v: 1.725, label: 'High (physical job / lots of walking)' },
];
