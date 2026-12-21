const QUICK_COMMERCE_IMAGES = {
  apple: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Pink_lady_and_cross_section.jpg/960px-Pink_lady_and_cross_section.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  banana: 'https://upload.wikimedia.org/wikipedia/commons/d/de/Bananavarieties.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  tomato: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Tomato_je.jpg/960px-Tomato_je.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  amul_milk: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Glass_of_Milk_%2833657535532%29.jpg/960px-Glass_of_Milk_%2833657535532%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  brown_bread: 'https://images.openfoodfacts.org/images/products/007/225/003/7129/front_en.159.400.jpg',
  eggs: 'https://images.openfoodfacts.org/images/products/848/000/051/2239/front_en.133.400.jpg',
  atta: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/26/Atta_flour.jpg/960px-Atta_flour.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  basmati_rice: 'https://upload.wikimedia.org/wikipedia/commons/0/07/Khyma_and_Basmati_rice.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  toor_dal: 'https://images.openfoodfacts.org/images/products/890/404/392/6216/front_en.5.400.jpg',
  garam_masala: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/Garammasalaphoto.jpg/960px-Garammasalaphoto.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  turmeric: 'https://images.openfoodfacts.org/images/products/890/178/642/5006/front_en.5.400.jpg',
  salt: 'https://images.openfoodfacts.org/images/products/890/404/390/1077/front_en.9.400.jpg',
  lays_chips: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/69/Potato-Chips.jpg/960px-Potato-Chips.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  kurkure: 'https://images.openfoodfacts.org/images/products/890/149/136/1026/front_en.51.400.jpg',
  aloo_bhujia: 'https://images.openfoodfacts.org/images/products/890/400/440/0731/front_en.28.400.jpg',
  parle_g: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bb/Parle-G.jpg/960px-Parle-G.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
  dairy_milk: 'https://images.openfoodfacts.org/images/products/762/220/233/4009/front_en.9.400.jpg',
  oreo: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1b/Oreo-Two-Cookies.png/960px-Oreo-Two-Cookies.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  coca_cola: 'https://images.openfoodfacts.org/images/products/544/900/005/4227/front_en.563.400.jpg',
  sprite: 'https://images.openfoodfacts.org/images/products/890/176/403/2912/front_en.48.400.jpg',
  mango_juice: 'https://upload.wikimedia.org/wikipedia/commons/7/74/Mangos_-_single_and_halved.jpg',
  maggi: 'https://images.openfoodfacts.org/images/products/890/105/802/3787/front_en.6.400.jpg',
  corn_flakes: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/Kellogg%27s_Corn_Flakes%2C_with_milk.jpg/960px-Kellogg%27s_Corn_Flakes%2C_with_milk.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  quaker_oats: 'https://upload.wikimedia.org/wikipedia/commons/9/97/Rolled_oats.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  dove_soap: 'https://images.openfoodfacts.org/images/products/871/160/080/4357/front_en.5.400.jpg',
  shampoo: 'https://upload.wikimedia.org/wikipedia/commons/7/7f/Hair_wash_with_shampoo.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  toothpaste: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/Toothpasteonbrush.jpg/960px-Toothpasteonbrush.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  lakme_lipstick: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/Applying_red_lipstick_-_model_Eve_Casini.jpg/960px-Applying_red_lipstick_-_model_Eve_Casini.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  kajal: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/99/Eye_make-up_%28mascara%29.jpg/960px-Eye_make-up_%28mascara%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  nivea_cream: 'https://upload.wikimedia.org/wikipedia/commons/3/38/Nivea_creme-by-RaBoe-01.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled',
  diapers: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d8/Disposablediaper.JPG/960px-Disposablediaper.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  baby_lotion: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/65/Banff_Centre_lotion_and_shampoo.jpg/960px-Banff_Centre_lotion_and_shampoo.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  baby_wipes: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/Erfrischungstuch.jpg/960px-Erfrischungstuch.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  surf_excel: 'https://images.openfoodfacts.org/images/products/890/910/602/6346/front_en.8.400.jpg',
  harpic: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/ToiletcleanersbyAlofok_%284%29.JPG/960px-ToiletcleanersbyAlofok_%284%29.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  lizol: 'https://upload.wikimedia.org/wikipedia/commons/4/4e/Disinfection_with_mop.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  milton_bottle: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Thermos.JPG/960px-Thermos.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  tupperware: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/Tupperware_Ultraplus.JPG/960px-Tupperware_Ultraplus.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
  pressure_cooker: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/Pressure_cooker.jpg/960px-Pressure_cooker.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  agarbatti: 'https://upload.wikimedia.org/wikipedia/commons/9/9c/Incense_sticks_in_bangalore.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  camphor: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/%281%29_Aarti_Thali%2C_Prayer_Plate_India.jpg/960px-%281%29_Aarti_Thali%2C_Prayer_Plate_India.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  cotton_wicks: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Diya_set_in_a_rangoli.jpg/960px-Diya_set_in_a_rangoli.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  notebook: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Notebooks.jpg/960px-Notebooks.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  pen: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/03-BICcristal2008-03-26.jpg/960px-03-BICcristal2008-03-26.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  pencil: 'https://upload.wikimedia.org/wikipedia/commons/0/08/Pencils_hb.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  earphones: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/S%C5%82uchawki_referencyjne_K-701_firmy_AKG.jpg/960px-S%C5%82uchawki_referencyjne_K-701_firmy_AKG.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  charger: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/Micro_USB_phone_charger.jpg/960px-Micro_USB_phone_charger.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
  power_bank: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Powerbank_integrated_charging_controller_with_LEDs_and_heat_sink_%28Selectec_HYT-Q3%29.jpg/960px-Powerbank_integrated_charging_controller_with_LEDs_and_heat_sink_%28Selectec_HYT-Q3%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
  thermometer: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/af/Digitales_Fieberthermometer.jpg/960px-Digitales_Fieberthermometer.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
  ors: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Oral_rehydration_solution.xcf/960px-Oral_rehydration_solution.xcf.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  first_aid: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/62/British_Red_Cross_First_Aid_Kits.jpg/960px-British_Red_Cross_First_Aid_Kits.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  dog_food: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Dog_food_in_a_bowl.jpg/960px-Dog_food_in_a_bowl.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  cat_food: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Gastrointestinal_Haiball_cat_dry_food_%28Royal_Canin%29.jpg/960px-Gastrointestinal_Haiball_cat_dry_food_%28Royal_Canin%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  cat_litter: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f7/Japanese_litter_box.jpg/960px-Japanese_litter_box.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  chicken: 'https://images.openfoodfacts.org/images/products/890/430/560/0649/front_en.5.400.jpg',
  fish: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/Rohu_at_Giant_Hypermarket_Kota_Damansara_20230203_105829.jpg/960px-Rohu_at_Giant_Hypermarket_Kota_Damansara_20230203_105829.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  prawns: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/98/Penaeus_monodon.jpg/960px-Penaeus_monodon.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  french_fries: 'https://upload.wikimedia.org/wikipedia/commons/8/83/French_Fries.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  green_peas: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Doperwt_rijserwt_peulen_Pisum_sativum.jpg/960px-Doperwt_rijserwt_peulen_Pisum_sativum.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  veg_momos: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Momo_nepal.jpg/960px-Momo_nepal.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  tshirt: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Man%27s_cotton_T-shirt%3B_White%2C_man%27s_size_XL%2C_short_sleeved%2C_crew_neck%3B_Printed_in_black_on_front%2C_%22LAMAR_BATHS%22%3B_white_label_in_%28ff3e4ffa-9455-47e5-8f56-571af5426102%29.jpg/960px-thumbnail.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
  leggings: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Bobbi_444_%288425519757%29.jpg/960px-Bobbi_444_%288425519757%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  socks: 'https://upload.wikimedia.org/wikipedia/commons/4/42/HandKnittedWhiteLaceSock.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  led_bulb: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Led-lampa.jpg/960px-Led-lampa.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  screwdriver: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Screw_Driver_display.jpg/960px-Screw_Driver_display.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  extension_board: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fa/Tricklestar_Plug_Strip.jpg/960px-Tricklestar_Plug_Strip.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  yoga_mat: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/06/Ardha-Nav%C4%81sana.JPG/960px-Ardha-Nav%C4%81sana.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  resistance_band: 'https://upload.wikimedia.org/wikipedia/commons/0/02/Trenirovachni_lastici_set.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  skipping_rope: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Ghanaian_kid_%28skipping_rope%29_06_%28cropped%29.jpg/960px-Ghanaian_kid_%28skipping_rope%29_06_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  blocks: 'https://upload.wikimedia.org/wikipedia/commons/2/22/Toyblocks.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  rc_car: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/46/Multifunctional_truck_remote_control.jpg/960px-Multifunctional_truck_remote_control.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
  teddy_bear: 'https://upload.wikimedia.org/wikipedia/commons/d/d8/Teddy_bear_early_1900s_-_Smithsonian_Museum_of_Natural_History.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled',
  car_freshener: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Febreze_air_fresheners.JPG/960px-Febreze_air_fresheners.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  microfiber: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Microfibre_cloth.jpg/960px-Microfibre_cloth.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
  bike_holder: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/2019-09-09_%40_18-20-20_etrex%2BZ5_-P1030944.jpg/960px-2019-09-09_%40_18-20-20_etrex%2BZ5_-P1030944.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
};

const CATALOG_SPECS = [
  // 1. Fruits & Vegetables
  ['roastery', 'Fruits & Vegetables', 'Fresh Fruits', 'Apple', 'Shimla Fresh', 135, 165, '500 g', 48, 320, 'apple', 'Crisp red apples sourced fresh daily from orchard cold-chains.', ['apple', 'fruits', 'fresh']],
  ['roastery', 'Fruits & Vegetables', 'Fresh Fruits', 'Banana', 'WayneMart Farms', 48, 60, '6 pcs', 64, 410, 'banana', 'Naturally ripened Robusta bananas rich in potassium & fibre.', ['banana', 'fruits', 'fresh']],
  ['roastery', 'Fruits & Vegetables', 'Daily Vegetables', 'Tomato', 'WayneMart Farms', 36, 48, '500 g', 72, 390, 'tomato', 'Firm juicy red hybrid tomatoes ideal for curries and salads.', ['tomato', 'vegetables', 'fresh']],

  // 2. Dairy, Bread & Eggs
  ['fresh', 'Dairy, Bread & Eggs', 'Milk', 'Amul Gold Milk', 'Amul', 68, 70, '1 Litre', 55, 510, 'amul_milk', 'Full cream homogenized pasteurized milk with rich taste.', ['milk', 'amul', 'dairy']],
  ['fresh', 'Dairy, Bread & Eggs', 'Breads', 'Brown Bread', 'Harvest Gold', 48, 52, '400 g', 40, 295, 'brown_bread', 'Soft whole-wheat brown bread baked daily with zero added trans fat.', ['bread', 'brown bread', 'breakfast']],
  ['fresh', 'Dairy, Bread & Eggs', 'Eggs', 'Eggs', 'FarmFresh Poultry', 72, 85, '6 pcs', 44, 380, 'eggs', 'Fresh farm table eggs inspected for shell quality and nutrition.', ['eggs', 'protein', 'breakfast']],

  // 3. Atta, Rice & Dal
  ['roastery', 'Atta, Rice & Dal', 'Flour & Atta', 'Aashirvaad Atta', 'Aashirvaad', 289, 325, '5 kg', 34, 420, 'atta', '100% pure MP Sharbati whole-wheat chalki atta for soft rotis.', ['atta', 'flour', 'staples']],
  ['roastery', 'Atta, Rice & Dal', 'Basmati Rice', 'India Gate Basmati Rice', 'India Gate', 245, 299, '1 kg', 38, 355, 'basmati_rice', 'Aged aromatic extra-long slender basmati rice for biryanis.', ['rice', 'basmati', 'staples']],
  ['roastery', 'Atta, Rice & Dal', 'Pulses & Dal', 'Toor Dal', 'Tata Sampann', 168, 195, '1 kg', 46, 310, 'toor_dal', 'Unpolished aromatic yellow arhar toor dal packed in hygienic pouches.', ['dal', 'toor dal', 'pulses']],

  // 4. Masala & Cooking Essentials
  ['roastery', 'Masala & Cooking Essentials', 'Blended Spices', 'MDH Garam Masala', 'MDH', 92, 98, '100 g', 52, 275, 'garam_masala', 'Signature balanced roast of Indian aromatic spices.', ['masala', 'mdh', 'spices']],
  ['roastery', 'Masala & Cooking Essentials', 'Powdered Spices', 'Everest Turmeric Powder', 'Everest', 64, 72, '200 g', 58, 290, 'turmeric', 'High-curcumin pure golden haldi powder for everyday cooking.', ['turmeric', 'haldi', 'spices']],
  ['roastery', 'Masala & Cooking Essentials', 'Salt & Sugar', 'Tata Salt', 'Tata', 28, 30, '1 kg', 90, 620, 'salt', 'Vacuum evaporated iodised pure white crystal salt.', ['salt', 'tata salt', 'essentials']],

  // 5. Snacks & Munchies
  ['fresh', 'Snacks & Munchies', 'Chips & Crisps', "Lay's Classic Chips", "Lay's", 20, 20, '50 g', 85, 540, 'lays_chips', 'Crispy golden classic salted potato chips for anytime crunch.', ['chips', 'lays', 'snacks']],
  ['fresh', 'Snacks & Munchies', 'Puffs & Extruded', 'Kurkure Masala Munch', 'Kurkure', 20, 20, '75 g', 82, 495, 'kurkure', 'Crunchy spiced rice and corn puffs with bold masala flavour.', ['kurkure', 'snacks', 'masala']],
  ['fresh', 'Snacks & Munchies', 'Namkeen', 'Haldiram Aloo Bhujia', "Haldiram's", 55, 60, '200 g', 50, 340, 'aloo_bhujia', 'Traditional crispy potato sev namkeen tossed with aromatic spices.', ['bhujia', 'haldiram', 'namkeen']],

  // 6. Biscuits, Chocolates & Sweets
  ['fresh', 'Biscuits, Chocolates & Sweets', 'Glucose Biscuits', 'Parle-G', 'Parle', 25, 25, '250 g', 95, 590, 'parle_g', 'Iconic golden wheat tea-time glucose biscuits packed fresh.', ['parle-g', 'biscuits', 'snacks']],
  ['fresh', 'Biscuits, Chocolates & Sweets', 'Milk Chocolates', 'Cadbury Dairy Milk', 'Cadbury', 45, 50, '52 g', 70, 520, 'dairy_milk', 'Velvety smooth milk chocolate bar crafted with rich cocoa.', ['chocolate', 'cadbury', 'sweets']],
  ['fresh', 'Biscuits, Chocolates & Sweets', 'Cream Biscuits', 'Oreo', 'Cadbury Oreo', 35, 40, '120 g', 68, 460, 'oreo', 'Dark chocolate wafer biscuits with classic sweet vanilla creme filling.', ['oreo', 'cookies', 'biscuits']],

  // 7. Cold Drinks & Beverages
  ['fresh', 'Cold Drinks & Beverages', 'Soft Drinks', 'Coca-Cola', 'Coca-Cola', 40, 40, '750 ml', 76, 510, 'coca_cola', 'Sparkling chilled classic cola refreshment bottle.', ['cola', 'coke', 'drinks']],
  ['fresh', 'Cold Drinks & Beverages', 'Lemon & Lime Fizz', 'Sprite', 'Sprite', 40, 40, '750 ml', 74, 480, 'sprite', 'Crisp clear lemon-lime sparkling refresher chilled for delivery.', ['sprite', 'soda', 'drinks']],
  ['fresh', 'Cold Drinks & Beverages', 'Fruit Juices', 'Real Mango Juice', 'Real Activ', 110, 125, '1 Litre', 42, 315, 'mango_juice', 'Rich Alphonso mango nectar beverage in resealable carton.', ['mango', 'juice', 'beverages']],

  // 8. Breakfast & Instant Food
  ['fresh', 'Breakfast & Instant Food', 'Instant Noodles', 'Maggi Noodles', 'Maggi', 56, 60, '280 g (Pack of 4)', 88, 640, 'maggi', '2-minute masala instant noodles with signature tastemaker.', ['maggi', 'noodles', 'instant']],
  ['fresh', 'Breakfast & Instant Food', 'Breakfast Cereals', "Kellogg's Corn Flakes", "Kellogg's", 195, 220, '475 g', 35, 285, 'corn_flakes', 'Golden toasted crunchy corn flakes enriched with vitamins and iron.', ['corn flakes', 'breakfast', 'cereal']],
  ['fresh', 'Breakfast & Instant Food', 'Oats & Muesli', 'Quaker Oats', 'Quaker', 185, 210, '1 kg', 40, 305, 'quaker_oats', '100% wholegrain rolled oats for high-fibre morning bowls.', ['oats', 'quaker', 'breakfast']],

  // 9. Personal Care
  ['wellness', 'Personal Care', 'Bath & Body', 'Dove Soap', 'Dove', 199, 225, '3 x 100 g', 48, 390, 'dove_soap', 'Cream beauty bathing bar with 1/4 moisturizing cream for soft skin.', ['soap', 'dove', 'bath']],
  ['wellness', 'Personal Care', 'Hair Care', 'Head & Shoulders Shampoo', 'Head & Shoulders', 295, 340, '340 ml', 36, 295, 'shampoo', 'Anti-dandruff smooth and silky shampoo for clean scalp care.', ['shampoo', 'hair', 'personal care']],
  ['wellness', 'Personal Care', 'Oral Care', 'Colgate Toothpaste', 'Colgate', 115, 130, '200 g', 62, 430, 'toothpaste', 'MaxFresh cooling crystals anticavity toothpaste for fresh breath.', ['toothpaste', 'colgate', 'oral care']],

  // 10. Beauty & Cosmetics
  ['wellness', 'Beauty & Cosmetics', 'Lip Care', 'Lakme Lipstick', 'Lakme', 399, 495, '3.6 g', 28, 175, 'lakme_lipstick', 'Rich pigmented matte lip colour with primer smooth finish.', ['lipstick', 'lakme', 'beauty']],
  ['wellness', 'Beauty & Cosmetics', 'Eye Makeup', 'Maybelline Kajal', 'Maybelline', 185, 210, '0.35 g', 42, 240, 'kajal', 'Smudge-proof 24-hour waterproof deep black colossal kajal.', ['kajal', 'eyeliner', 'beauty']],
  ['wellness', 'Beauty & Cosmetics', 'Skin Moisturizer', 'Nivea Face Cream', 'Nivea', 215, 245, '100 ml', 45, 265, 'nivea_cream', 'Light hydrating non-greasy moisturizer enriched with vitamin E.', ['nivea', 'cream', 'skincare']],

  // 11. Baby Care & Kids
  ['wellness', 'Baby Care & Kids', 'Diapers', 'Pampers Diapers', 'Pampers', 549, 649, '32 Pants (M)', 30, 310, 'diapers', 'Ultra-soft breathable pants with 12-hour dryness lock.', ['diapers', 'pampers', 'baby']],
  ['wellness', 'Baby Care & Kids', 'Baby Skincare', 'Himalaya Baby Lotion', 'Himalaya', 210, 250, '400 ml', 34, 215, 'baby_lotion', 'Gentle olive oil & almond moisturizing lotion for delicate baby skin.', ['baby lotion', 'himalaya', 'baby']],
  ['wellness', 'Baby Care & Kids', 'Baby Wipes', "Johnson's Baby Wipes", "Johnson's", 165, 195, '72 Wipes', 46, 260, 'baby_wipes', 'Extra-mild alcohol-free cleansing skincare wipes for newborns.', ['wipes', 'baby', 'johnsons']],

  // 12. Cleaning & Household
  ['roastery', 'Cleaning & Household', 'Laundry Care', 'Surf Excel Detergent', 'Surf Excel', 245, 280, '2 kg', 38, 365, 'surf_excel', 'Easy Wash detergent powder for tough stain removal in one scoop.', ['detergent', 'surf excel', 'cleaning']],
  ['roastery', 'Cleaning & Household', 'Bathroom Cleaners', 'Harpic Toilet Cleaner', 'Harpic', 195, 225, '1 Litre', 44, 330, 'harpic', 'Power Plus disinfectant gel removing 99.9% germs and limescale.', ['harpic', 'toilet cleaner', 'household']],
  ['roastery', 'Cleaning & Household', 'Surface Disinfectants', 'Lizol Floor Cleaner', 'Lizol', 205, 240, '1 Litre', 42, 310, 'lizol', 'Citrus surface disinfectant liquid leaving floors sparkling clean.', ['lizol', 'floor cleaner', 'cleaning']],

  // 13. Home & Kitchen
  ['roastery', 'Home & Kitchen', 'Bottles & Flasks', 'Milton Water Bottle', 'Milton', 649, 795, '1000 ml', 24, 180, 'milton_bottle', 'Thermosteel 24-hour hot and cold insulated stainless steel flask.', ['bottle', 'milton', 'kitchen']],
  ['roastery', 'Home & Kitchen', 'Storage & Containers', 'Tupperware Container', 'Tupperware', 349, 420, 'Set of 2 (500 ml)', 26, 155, 'tupperware', 'Leakproof BPA-free modular kitchen food storage containers.', ['tupperware', 'container', 'storage']],
  ['roastery', 'Home & Kitchen', 'Cookware', 'Prestige Pressure Cooker', 'Prestige', 1599, 1995, '3 Litre', 14, 125, 'pressure_cooker', 'Heavy-base stainless steel Svachh pressure cooker with safety valve.', ['cooker', 'prestige', 'kitchen']],

  // 14. Pooja & Religious
  ['roastery', 'Pooja & Religious', 'Incense Sticks', 'Mangaldeep Agarbatti', 'Mangaldeep', 55, 65, '100 Sticks', 60, 290, 'agarbatti', 'Soothing sandalwood temple fragrance long-burning agarbatti.', ['agarbatti', 'pooja', 'incense']],
  ['roastery', 'Pooja & Religious', 'Camphor & Dhoop', 'Camphor Tablets', 'Shubh Pooja', 85, 100, '100 g', 48, 230, 'camphor', 'Pure white smokeless aarti camphor tablets.', ['camphor', 'kapoor', 'pooja']],
  ['roastery', 'Pooja & Religious', 'Diya & Wicks', 'Cotton Wicks', 'Shubh Pooja', 35, 45, '100 pcs', 75, 250, 'cotton_wicks', 'Hand-rolled virgin long cotton batti wicks for oil diyas.', ['wicks', 'batti', 'pooja']],

  // 15. Stationery & Office
  ['roastery', 'Stationery & Office', 'Notebooks', 'Classmate Notebook', 'Classmate', 65, 75, '180 Pages (Single Line)', 70, 320, 'notebook', 'Whiter brighter eco-friendly ruled spiral/softcover notebook.', ['notebook', 'classmate', 'stationery']],
  ['roastery', 'Stationery & Office', 'Pens', 'Reynolds Pen', 'Reynolds', 50, 60, 'Pack of 5', 80, 355, 'pen', 'Smooth fast-flowing blue ballpoint ink pens for crisp notes.', ['pen', 'reynolds', 'office']],
  ['roastery', 'Stationery & Office', 'Pencils', 'Apsara Pencil', 'Apsara', 55, 65, 'Pack of 10', 65, 275, 'pencil', 'Extra-dark HB platinum bonded graphite pencils with eraser.', ['pencil', 'apsara', 'stationery']],

  // 16. Electronics & Accessories
  ['roastery', 'Electronics & Accessories', 'Audio', 'boAt Earphones', 'boAt', 499, 999, 'BassHeads 100', 25, 210, 'earphones', 'Hawk-inspired wired earphones with HD mic and punchy bass.', ['earphones', 'boat', 'audio']],
  ['roastery', 'Electronics & Accessories', 'Chargers & Cables', 'Portronics Charger', 'Portronics', 599, 899, '20W USB-C Adapter', 22, 165, 'charger', 'Compact fast PD wall adapter with surge protection.', ['charger', 'portronics', 'usb-c']],
  ['roastery', 'Electronics & Accessories', 'Power Banks', 'Ambrane Power Bank', 'Ambrane', 1099, 1599, '10000 mAh', 18, 195, 'power_bank', 'Dual-output 22.5W rapid charge lithium-polymer power bank.', ['power bank', 'ambrane', 'electronics']],

  // 17. Health & Wellness
  ['wellness', 'Health & Wellness', 'Health Devices', 'Digital Thermometer', 'Dr. Trust Care', 249, 349, '1 Unit', 28, 190, 'thermometer', 'Fast waterproof clinical fever thermometer with fever alarm.', ['thermometer', 'health', 'wellness']],
  ['wellness', 'Health & Wellness', 'Hydration & ORS', 'ORS Sachets', 'Electral WHO', 110, 125, 'Pack of 5', 65, 340, 'ors', 'WHO oral rehydration electrolyte powder for instant recovery.', ['ors', 'hydration', 'health']],
  ['wellness', 'Health & Wellness', 'First Aid', 'First Aid Kit', 'CareFirst Emergency', 349, 449, '24-Piece Pouch', 26, 150, 'first_aid', 'Essential bandages, antiseptic swabs, gauze and medical tape kit.', ['first aid', 'health', 'care']],

  // 18. Pet Supplies
  ['roastery', 'Pet Supplies', 'Dog Food', 'Drools Dog Food', 'Drools', 295, 345, '1.2 kg', 28, 190, 'dog_food', 'Complete nutrition chicken & egg adult dry kibble.', ['dog food', 'drools', 'pets']],
  ['roastery', 'Pet Supplies', 'Cat Food', 'Whiskas Cat Food', 'Whiskas', 245, 275, '480 g', 30, 175, 'cat_food', 'Ocean fish crunchy pockets balanced nutrition for adult cats.', ['cat food', 'whiskas', 'pets']],
  ['roastery', 'Pet Supplies', 'Pet Hygiene', 'Cat Litter', 'PurrClean', 349, 420, '5 kg', 20, 130, 'cat_litter', 'Fast-clumping low-dust lavender scented bentonite cat litter.', ['cat litter', 'pets', 'hygiene']],

  // 19. Meat, Fish & Seafood
  ['fresh', 'Meat, Fish & Seafood', 'Fresh Poultry', 'Fresh Chicken Curry Cut', 'WayneMart Meats', 249, 285, '500 g', 26, 280, 'chicken', 'Antibiotic-residue-free chilled skinless curry cut chicken.', ['chicken', 'meat', 'fresh']],
  ['fresh', 'Meat, Fish & Seafood', 'Freshwater Fish', 'Fresh Rohu Fish', 'WayneMart Catch', 235, 270, '500 g', 20, 165, 'fish', 'Cleaned Bengali-cut freshwater rohu steaks packed chilled.', ['fish', 'rohu', 'seafood']],
  ['fresh', 'Meat, Fish & Seafood', 'Seafood & Prawns', 'Fresh Prawns', 'WayneMart Catch', 385, 445, '250 g (Peeled)', 18, 195, 'prawns', 'Deveined peeled medium coastal tiger prawns packed on ice.', ['prawns', 'seafood', 'fish']],

  // 20. Frozen Foods
  ['fresh', 'Frozen Foods', 'Frozen Snacks', 'McCain French Fries', 'McCain', 129, 145, '420 g', 38, 345, 'french_fries', 'Golden crunchy classic salted frozen potato french fries.', ['fries', 'mccain', 'frozen']],
  ['fresh', 'Frozen Foods', 'Frozen Vegetables', 'Frozen Green Peas', 'Safal Frozen', 99, 115, '500 g', 42, 310, 'green_peas', 'Sweet tender flash-frozen green peas ready in minutes.', ['peas', 'frozen', 'vegetables']],
  ['fresh', 'Frozen Foods', 'Frozen Snacks', 'Frozen Veg Momos', 'Prasuma / Chef Fresh', 175, 205, '10 pcs (240 g)', 32, 275, 'veg_momos', 'Juicy Himalayan veggie momos with spicy red chilli dip.', ['momos', 'frozen', 'snacks']],

  // 21. Clothing & Fashion
  ['roastery', 'Clothing & Fashion', "Men's Basics", "Men's Cotton T-Shirt", 'UrbanWeave', 399, 599, 'Size M / L', 24, 145, 'tshirt', '100% combed ringspun cotton breathable crew neck tee.', ['tshirt', 'clothing', 'fashion']],
  ['roastery', 'Clothing & Fashion', "Women's Activewear", "Women's Leggings", 'UrbanWeave', 449, 699, 'Free Size / M', 22, 130, 'leggings', 'Four-way stretch super-soft ankle-length cotton lycra leggings.', ['leggings', 'fashion', 'apparel']],
  ['roastery', 'Clothing & Fashion', 'Everyday Socks', 'Ankle Socks', 'Jockey Comfort', 149, 189, 'Pack of 3 Pairs', 40, 210, 'socks', 'Cushioned combed-cotton breathable ankle socks.', ['socks', 'clothing', 'fashion']],

  // 22. Home Improvement & Hardware
  ['roastery', 'Home Improvement & Hardware', 'Lighting', 'Philips LED Bulb', 'Philips', 135, 165, '9W Cool Day White', 46, 260, 'led_bulb', 'Energy-saving glare-free B22 9-watt LED home bulb.', ['bulb', 'philips', 'hardware']],
  ['roastery', 'Home Improvement & Hardware', 'Hand Tools', 'Screwdriver Set', 'Stanley / Taparia', 349, 449, '8-in-1 Precision Kit', 20, 140, 'screwdriver', 'Hardened chrome-vanadium magnetic screwdriver multi-bit tool kit.', ['screwdriver', 'tools', 'hardware']],
  ['roastery', 'Home Improvement & Hardware', 'Electricals', 'Extension Board', 'Anchor / Havells', 449, 549, '4-Socket 2m Cord', 25, 185, 'extension_board', 'Surge-protected 4-socket universal power strip with master switch.', ['extension board', 'electrical', 'hardware']],

  // 23. Sports & Fitness
  ['roastery', 'Sports & Fitness', 'Yoga & Mats', 'Yoga Mat', 'Boldfit', 499, 799, '6 mm Anti-Skid', 22, 175, 'yoga_mat', 'High-density NBR cushioned anti-slip home workout yoga mat.', ['yoga mat', 'fitness', 'sports']],
  ['roastery', 'Sports & Fitness', 'Workout Gear', 'Resistance Band', 'Boldfit', 249, 349, 'Medium 15 kg Loop', 30, 160, 'resistance_band', 'Durable natural latex strength-training toning resistance band.', ['resistance band', 'fitness', 'workout']],
  ['roastery', 'Sports & Fitness', 'Cardio', 'Skipping Rope', 'Nivia / Strauss', 179, 249, 'Adjustable 2.8 m', 34, 155, 'skipping_rope', 'Tangle-free ball-bearing speed jump rope with foam grips.', ['skipping rope', 'cardio', 'sports']],

  // 24. Toys & Games
  ['roastery', 'Toys & Games', 'Creative Toys', 'Building Blocks', 'Funskool', 399, 499, '80 Pcs Set', 20, 145, 'blocks', 'Colorful interlocking stem creative building bricks for kids 3+.', ['blocks', 'toys', 'kids']],
  ['roastery', 'Toys & Games', 'RC Toys', 'Remote Control Car', 'Skillmatics / SpeedX', 699, 999, '1:24 Scale Racing', 15, 130, 'rc_car', 'High-speed rechargeable 4-channel radio-controlled stunt car.', ['rc car', 'toys', 'games']],
  ['roastery', 'Toys & Games', 'Soft Toys', 'Teddy Bear', 'CuddleClub', 349, 499, '30 cm Plush', 24, 165, 'teddy_bear', 'Ultra-soft washable huggable plush brown teddy bear.', ['teddy bear', 'toys', 'gift']],

  // 25. Automobile Essentials
  ['roastery', 'Automobile Essentials', 'Car Care', 'Car Air Freshener', 'Godrej Aer', 269, 325, '45 g Twist Gel', 38, 220, 'car_freshener', 'Long-lasting spill-proof car dashboard musk fragrance gel.', ['air freshener', 'car', 'auto']],
  ['roastery', 'Automobile Essentials', 'Cleaning Cloths', 'Microfiber Cleaning Cloth', '3M / Wavex', 179, 249, 'Pack of 3 (400 GSM)', 45, 245, 'microfiber', 'Lint-free swirl-free ultra-absorbent auto detailing cloths.', ['microfiber', 'cloth', 'car']],
  ['roastery', 'Automobile Essentials', 'Two-Wheeler Gear', 'Bike Mobile Holder', 'Bobotrak Pro', 399, 599, 'Handlebar Claw Mount', 22, 180, 'bike_holder', 'Shockproof 360-degree handlebar smartphone mount for riders.', ['mobile holder', 'bike', 'automobile']],
];

function buildQuickCommerceCatalog({ roasteryId, freshHubId, wellnessHubId }) {
  const storeByBucket = {
    roastery: roasteryId,
    fresh: freshHubId || roasteryId,
    wellness: wellnessHubId || roasteryId,
  };

  return CATALOG_SPECS.map((entry, idx) => {
    const [
      bucket,
      category,
      subcategory,
      name,
      brand,
      sellingPrice,
      mrp,
      unitLabel,
      availableStock,
      totalSold,
      imgKey,
      description,
      tags,
    ] = entry;
    const skuNum = String(idx + 1).padStart(3, '0');
    const code = category
      .replace(/[^A-Za-z]/g, '')
      .slice(0, 3)
      .toUpperCase();
    const imgUrl = QUICK_COMMERCE_IMAGES[imgKey];
    return {
      store: storeByBucket[bucket],
      name,
      brand,
      category,
      subcategory,
      description,
      images: [imgUrl],
      sellingPrice,
      mrp,
      discountPercent: mrp > sellingPrice ? Math.round(((mrp - sellingPrice) / mrp) * 100) : 0,
      sku: `WM-${code}-${skuNum}`,
      unitLabel,
      availableStock,
      minStockAlert: Math.max(5, Math.floor(availableStock * 0.2)),
      totalSold,
      tags,
    };
  });
}

module.exports = {
  QUICK_COMMERCE_IMAGES,
  CATALOG_SPECS,
  buildQuickCommerceCatalog,
};
