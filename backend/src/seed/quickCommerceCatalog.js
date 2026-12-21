const QUICK_COMMERCE_IMAGES = {
  "apple": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Pink_lady_and_cross_section.jpg/960px-Pink_lady_and_cross_section.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "banana": "https://upload.wikimedia.org/wikipedia/commons/d/de/Bananavarieties.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "tomato": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Tomato_je.jpg/960px-Tomato_je.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "amul_milk": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Glass_of_Milk_%2833657535532%29.jpg/960px-Glass_of_Milk_%2833657535532%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "brown_bread": "https://images.openfoodfacts.org/images/products/007/225/003/7129/front_en.159.400.jpg",
  "eggs": "https://images.openfoodfacts.org/images/products/848/000/051/2239/front_en.133.400.jpg",
  "atta": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/26/Atta_flour.jpg/960px-Atta_flour.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "basmati_rice": "https://upload.wikimedia.org/wikipedia/commons/0/07/Khyma_and_Basmati_rice.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "toor_dal": "https://images.openfoodfacts.org/images/products/890/404/392/6216/front_en.5.400.jpg",
  "garam_masala": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/Garammasalaphoto.jpg/960px-Garammasalaphoto.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "turmeric": "https://images.openfoodfacts.org/images/products/890/178/642/5006/front_en.5.400.jpg",
  "salt": "https://images.openfoodfacts.org/images/products/890/404/390/1077/front_en.9.400.jpg",
  "lays_chips": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/69/Potato-Chips.jpg/960px-Potato-Chips.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "kurkure": "https://images.openfoodfacts.org/images/products/890/149/136/1026/front_en.51.400.jpg",
  "aloo_bhujia": "https://images.openfoodfacts.org/images/products/890/400/440/0731/front_en.28.400.jpg",
  "parle_g": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bb/Parle-G.jpg/960px-Parle-G.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "dairy_milk": "https://images.openfoodfacts.org/images/products/762/220/233/4009/front_en.9.400.jpg",
  "oreo": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1b/Oreo-Two-Cookies.png/960px-Oreo-Two-Cookies.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "coca_cola": "https://images.openfoodfacts.org/images/products/544/900/005/4227/front_en.563.400.jpg",
  "sprite": "https://images.openfoodfacts.org/images/products/890/176/403/2912/front_en.48.400.jpg",
  "mango_juice": "https://upload.wikimedia.org/wikipedia/commons/7/74/Mangos_-_single_and_halved.jpg",
  "maggi": "https://images.openfoodfacts.org/images/products/890/105/802/3787/front_en.6.400.jpg",
  "corn_flakes": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/Kellogg%27s_Corn_Flakes%2C_with_milk.jpg/960px-Kellogg%27s_Corn_Flakes%2C_with_milk.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "quaker_oats": "https://upload.wikimedia.org/wikipedia/commons/9/97/Rolled_oats.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "dove_soap": "https://images.openfoodfacts.org/images/products/871/160/080/4357/front_en.5.400.jpg",
  "shampoo": "https://upload.wikimedia.org/wikipedia/commons/7/7f/Hair_wash_with_shampoo.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "toothpaste": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/Toothpasteonbrush.jpg/960px-Toothpasteonbrush.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "lakme_lipstick": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3e/Applying_red_lipstick_-_model_Eve_Casini.jpg/960px-Applying_red_lipstick_-_model_Eve_Casini.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "kajal": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/99/Eye_make-up_%28mascara%29.jpg/960px-Eye_make-up_%28mascara%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "nivea_cream": "https://upload.wikimedia.org/wikipedia/commons/3/38/Nivea_creme-by-RaBoe-01.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
  "diapers": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d8/Disposablediaper.JPG/960px-Disposablediaper.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "baby_lotion": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/65/Banff_Centre_lotion_and_shampoo.jpg/960px-Banff_Centre_lotion_and_shampoo.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "baby_wipes": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b0/Erfrischungstuch.jpg/960px-Erfrischungstuch.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "surf_excel": "https://images.openfoodfacts.org/images/products/890/910/602/6346/front_en.8.400.jpg",
  "harpic": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/ToiletcleanersbyAlofok_%284%29.JPG/960px-ToiletcleanersbyAlofok_%284%29.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "lizol": "https://upload.wikimedia.org/wikipedia/commons/4/4e/Disinfection_with_mop.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "milton_bottle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Thermos.JPG/960px-Thermos.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "tupperware": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/Tupperware_Ultraplus.JPG/960px-Tupperware_Ultraplus.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "pressure_cooker": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/58/Pressure_cooker.jpg/960px-Pressure_cooker.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "agarbatti": "https://upload.wikimedia.org/wikipedia/commons/9/9c/Incense_sticks_in_bangalore.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "camphor": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/%281%29_Aarti_Thali%2C_Prayer_Plate_India.jpg/960px-%281%29_Aarti_Thali%2C_Prayer_Plate_India.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "cotton_wicks": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Diya_set_in_a_rangoli.jpg/960px-Diya_set_in_a_rangoli.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "notebook": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Notebooks.jpg/960px-Notebooks.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "pen": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/03-BICcristal2008-03-26.jpg/960px-03-BICcristal2008-03-26.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "pencil": "https://upload.wikimedia.org/wikipedia/commons/0/08/Pencils_hb.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "earphones": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/S%C5%82uchawki_referencyjne_K-701_firmy_AKG.jpg/960px-S%C5%82uchawki_referencyjne_K-701_firmy_AKG.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "charger": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/Micro_USB_phone_charger.jpg/960px-Micro_USB_phone_charger.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "power_bank": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Powerbank_integrated_charging_controller_with_LEDs_and_heat_sink_%28Selectec_HYT-Q3%29.jpg/960px-Powerbank_integrated_charging_controller_with_LEDs_and_heat_sink_%28Selectec_HYT-Q3%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "thermometer": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/af/Digitales_Fieberthermometer.jpg/960px-Digitales_Fieberthermometer.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "ors": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Oral_rehydration_solution.xcf/960px-Oral_rehydration_solution.xcf.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "first_aid": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/62/British_Red_Cross_First_Aid_Kits.jpg/960px-British_Red_Cross_First_Aid_Kits.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "dog_food": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Dog_food_in_a_bowl.jpg/960px-Dog_food_in_a_bowl.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "cat_food": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Gastrointestinal_Haiball_cat_dry_food_%28Royal_Canin%29.jpg/960px-Gastrointestinal_Haiball_cat_dry_food_%28Royal_Canin%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "cat_litter": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f7/Japanese_litter_box.jpg/960px-Japanese_litter_box.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "chicken": "https://images.openfoodfacts.org/images/products/890/430/560/0649/front_en.5.400.jpg",
  "fish": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/Rohu_at_Giant_Hypermarket_Kota_Damansara_20230203_105829.jpg/960px-Rohu_at_Giant_Hypermarket_Kota_Damansara_20230203_105829.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "prawns": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/98/Penaeus_monodon.jpg/960px-Penaeus_monodon.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "french_fries": "https://upload.wikimedia.org/wikipedia/commons/8/83/French_Fries.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "green_peas": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Doperwt_rijserwt_peulen_Pisum_sativum.jpg/960px-Doperwt_rijserwt_peulen_Pisum_sativum.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "veg_momos": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Momo_nepal.jpg/960px-Momo_nepal.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "tshirt": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Man%27s_cotton_T-shirt%3B_White%2C_man%27s_size_XL%2C_short_sleeved%2C_crew_neck%3B_Printed_in_black_on_front%2C_%22LAMAR_BATHS%22%3B_white_label_in_%28ff3e4ffa-9455-47e5-8f56-571af5426102%29.jpg/960px-thumbnail.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "leggings": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Bobbi_444_%288425519757%29.jpg/960px-Bobbi_444_%288425519757%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "socks": "https://upload.wikimedia.org/wikipedia/commons/4/42/HandKnittedWhiteLaceSock.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "led_bulb": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Led-lampa.jpg/960px-Led-lampa.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "screwdriver": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Screw_Driver_display.jpg/960px-Screw_Driver_display.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "extension_board": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fa/Tricklestar_Plug_Strip.jpg/960px-Tricklestar_Plug_Strip.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "yoga_mat": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/06/Ardha-Nav%C4%81sana.JPG/960px-Ardha-Nav%C4%81sana.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "resistance_band": "https://upload.wikimedia.org/wikipedia/commons/0/02/Trenirovachni_lastici_set.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "skipping_rope": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/24/Ghanaian_kid_%28skipping_rope%29_06_%28cropped%29.jpg/960px-Ghanaian_kid_%28skipping_rope%29_06_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "blocks": "https://upload.wikimedia.org/wikipedia/commons/2/22/Toyblocks.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "rc_car": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/46/Multifunctional_truck_remote_control.jpg/960px-Multifunctional_truck_remote_control.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "teddy_bear": "https://upload.wikimedia.org/wikipedia/commons/d/d8/Teddy_bear_early_1900s_-_Smithsonian_Museum_of_Natural_History.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "car_freshener": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Febreze_air_fresheners.JPG/960px-Febreze_air_fresheners.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "microfiber": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/87/Microfibre_cloth.jpg/960px-Microfibre_cloth.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "bike_holder": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/2019-09-09_%40_18-20-20_etrex%2BZ5_-P1030944.jpg/960px-2019-09-09_%40_18-20-20_etrex%2BZ5_-P1030944.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "potato": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/16/Aubergine_%26_Potato_curry_%28506336160%29.jpg/960px-Aubergine_%26_Potato_curry_%28506336160%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "onion": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/06/Red_onion%2C_half.jpg/960px-Red_onion%2C_half.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "mango": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Near_ripe_mangoes.jpg/960px-Near_ripe_mangoes.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "pomegranate": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ec/An_opened_pomegranate.JPG/960px-An_opened_pomegranate.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "carrot": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/01/A_tray_of_fresh_carrots.jpg/960px-A_tray_of_fresh_carrots.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "spinach": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4e/Fresh_Spinach_and_Kale_harvest_at_the_farm.jpg/960px-Fresh_Spinach_and_Kale_harvest_at_the_farm.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "cucumber": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0a/Kurkkuja.jpg/960px-Kurkkuja.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "butter": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/Workers_packaging_butter_in_dairy_factory_%28AM_88151-1%29.jpg/960px-Workers_packaging_butter_in_dairy_factory_%28AM_88151-1%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "curd_yogurt": "https://upload.wikimedia.org/wikipedia/commons/9/96/Lakh_au_yaourt.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
  "paneer": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ac/Cottage_cheese_in_spinach_gravy%28palak_paneer%29.jpg/960px-Cottage_cheese_in_spinach_gravy%28palak_paneer%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "white_bread": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cd/Sandwich_bread_%28Bakers_Choice%29.JPG/960px-Sandwich_bread_%28Bakers_Choice%29.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "lassi": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Buttermilk-%28right%29-and-Milk-%28left%29.jpg/960px-Buttermilk-%28right%29-and-Milk-%28left%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "besan": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5e/Gram_flour_AvL.jpg/960px-Gram_flour_AvL.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "moong_dal": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2a/Moong_Dal.jpg/960px-Moong_Dal.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "poha": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Poha%2C_a_snack_made_of_flattened_rice.jpg/960px-Poha%2C_a_snack_made_of_flattened_rice.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "sooji_rava": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c6/Sa_semolina_far.jpg/960px-Sa_semolina_far.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "rajma": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fd/Rajma%2C_kidney_beans%2C_served_with_chawal%2C_rice.jpg/960px-Rajma%2C_kidney_beans%2C_served_with_chawal%2C_rice.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "coriander_powder": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/23/Spices_in_an_Indian_kitchen.JPG/960px-Spices_in_an_Indian_kitchen.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "cumin_seeds": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6e/Cumin.JPG/960px-Cumin.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "masala_chips": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d4/Extra_Spicy_Golgappa.jpg/960px-Extra_Spicy_Golgappa.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "nachos": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e2/Taqueria%2C_Notting_Hill%2C_London_%286147899081%29.jpg/960px-Taqueria%2C_Notting_Hill%2C_London_%286147899081%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "popcorn": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/20171027-AMS-LSC-1278_%2838068318321%29.jpg/960px-20171027-AMS-LSC-1278_%2838068318321%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "pringles_chips": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Lays_Wavy_Chocolate_Covered_Potato_Chips.jpg/960px-Lays_Wavy_Chocolate_Covered_Potato_Chips.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "butter_cookies": "https://upload.wikimedia.org/wikipedia/commons/1/12/Mailanderli.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
  "dark_fantasy": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/93/McVitie%27s_chocolate_digestive_biscuit.jpg/960px-McVitie%27s_chocolate_digestive_biscuit.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "caramel_chocolate": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/af/YES_Torty_Caramel.JPG/960px-YES_Torty_Caramel.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "gulab_jamun": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/Gulab_Jamun_indian_Sweet.jpg/960px-Gulab_Jamun_indian_Sweet.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "soan_papdi": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6c/Soan_sohan_papdi_India_Festive_Sweets.jpg/960px-Soan_sohan_papdi_India_Festive_Sweets.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "pepsi": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/COCA-COLA_CAN_%26_PEPSI-COLA_CAN_CHINESE_VERSION_%283%29.jpg/960px-COCA-COLA_CAN_%26_PEPSI-COLA_CAN_CHINESE_VERSION_%283%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "thums_up": "https://upload.wikimedia.org/wikipedia/commons/c/cf/Tumbler_of_cola_with_ice.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
  "red_bull": "https://upload.wikimedia.org/wikipedia/commons/4/41/Battery_Energy_Drink-can-bottle.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
  "water_bottle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/BORJOMI_GEORGIAN_MINERAL_WATER_plastic_bottle0.5_barcode4860019001353_codeCP1RUBY1_date31.07.2019L12_1.jpg/960px-BORJOMI_GEORGIAN_MINERAL_WATER_plastic_bottle0.5_barcode4860019001353_codeCP1RUBY1_date31.07.2019L12_1.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "mixed_fruit_juice": "https://upload.wikimedia.org/wikipedia/commons/a/af/Sucus_Vaccinium_mixta.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
  "yippee_noodles": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f1/Chilli_ramen_noodles.jpg/960px-Chilli_ramen_noodles.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "chocos_cereal": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b6/%28a_glass_of_orange_juice_with_a_banana%2C_a_round_waffle%2C_a_bowl_of_chocolate_breakfast_cereal_with_milk%29.jpg/960px-%28a_glass_of_orange_juice_with_a_banana%2C_a_round_waffle%2C_a_bowl_of_chocolate_breakfast_cereal_with_milk%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "rava_idli": "https://upload.wikimedia.org/wikipedia/commons/6/6a/Idli_with_Sambar_and_Chutney_-_Chennai_Banana_Leaf%2C_Syndal.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
  "dettol_soap": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ad/Savonnettes_au_march%C3%A9_d%27Orange.jpg/960px-Savonnettes_au_march%C3%A9_d%27Orange.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "sensodyne": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4c/MC_%E6%BE%B3%E9%96%80_Macau_%E6%BE%B3%E9%96%80%E5%8D%8A%E5%B3%B6_Macao_Peninsula_%E5%BE%97%E5%8B%9D%E9%A6%AC%E8%B7%AF_2_Estrada_da_Vit%C3%B3ria_%E7%9A%87%E9%83%BD%E9%85%92%E5%BA%97_Royal_Macau_Hotel_hotel_%E6%B5%B4%E5%AE%A4_bathroom_November_2024_R12S_toothpaste_02.jpg/960px-thumbnail.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "vitamin_c_serum": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/Woman_applying_serum_on_her_face_closeup.jpg/960px-Woman_applying_serum_on_her_face_closeup.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "detergent_tide": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4a/Distinctive_washing_powder_-_just_one_scoop_is_all_thats_needed.jpg/960px-Distinctive_washing_powder_-_just_one_scoop_is_all_thats_needed.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "frying_pan": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/Tortilla_de_papas_argentina_en_sart%C3%A9n_de_tefl%C3%B3n.jpg/960px-Tortilla_de_papas_argentina_en_sart%C3%A9n_de_tefl%C3%B3n.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "vegetable_peeler": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/20/Peeler_01_Pengo.jpg/960px-Peeler_01_Pengo.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "chandan_paste": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Making_Sandalwood_Paste.jpg/960px-Making_Sandalwood_Paste.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "pooja_rose_water": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/Glass_bottle_Met_63.157.2.jpg/960px-Glass_bottle_Met_63.157.2.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "markers": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dc/Blue_Expo_marker_in_whiteboard_holder.JPG/960px-Blue_Expo_marker_in_whiteboard_holder.JPG?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "sticky_notes": "https://upload.wikimedia.org/wikipedia/commons/d/d9/Post-it.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail_unscaled",
  "antiseptic_liquid": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cc/%27Branalcane%27_tonic%2C_London%2C_England%2C_1895-1930_Wellcome_L0059027.jpg/960px-%27Branalcane%27_tonic%2C_London%2C_England%2C_1895-1930_Wellcome_L0059027.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "face_mask": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1a/An_used_disposable_mask_littered_in_Japan.jpg/960px-An_used_disposable_mask_littered_in_Japan.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "pet_bowl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8d/Pyrrhura_cruentata_-pet_feeding_from_food_bowl.jpg/960px-Pyrrhura_cruentata_-pet_feeding_from_food_bowl.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "dog_leash": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/FUR_HARNESS_SET_WITH_DOG.jpg/960px-FUR_HARNESS_SET_WITH_DOG.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "fish_fillet": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7e/Sturgeon_raw_steaks_in_Centr%C4%81ltirgus%2C_Riga%2C_Latvia%2C_May_2019.jpg/960px-Sturgeon_raw_steaks_in_Centr%C4%81ltirgus%2C_Riga%2C_Latvia%2C_May_2019.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "chicken_keema": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ec/%D5%89%D5%A5%D6%83%D5%A1%D5%AE_%D5%B0%D5%A1%D5%BE%D5%AB_%D6%84%D5%B5%D5%A1%D5%A2%D5%A1%D5%A2.jpg/960px-%D5%89%D5%A5%D6%83%D5%A1%D5%AE_%D5%B0%D5%A1%D5%BE%D5%AB_%D6%84%D5%B5%D5%A1%D5%A2%D5%A1%D5%A2.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "formal_socks": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5d/Socks%2C_pair_%28AM_1996.75.13%29.jpg/960px-Socks%2C_pair_%28AM_1996.75.13%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "electrical_tape": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/09/Ca_1970_roll_of_polyethylene_electrical_insulating_tape_by_Norgesplaster_AS_Mosby_Norway.jpg/960px-Ca_1970_roll_of_polyethylene_electrical_insulating_tape_by_Norgesplaster_AS_Mosby_Norway.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "voltage_tester": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/Voltage_test_light_active.jpg/960px-Voltage_test_light_active.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "cricket_ball": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/Tennisball.jpg/960px-Tennisball.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "football": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/Adidas_soccer_ball_on_a_grass_pitch_%28Unsplash%29.jpg/960px-Adidas_soccer_ball_on_a_grass_pitch_%28Unsplash%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "rubiks_cube": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/83/Fun_facts_about_Rubik%E2%80%99s_Cube.jpg/960px-Fun_facts_about_Rubik%E2%80%99s_Cube.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "car_charger": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/05/Apple_Plug_%283885641487%29.jpg/960px-Apple_Plug_%283885641487%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail",
  "sona_masoori": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/Poha.jpg/500px-Poha.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "toned_milk": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Glass_of_Milk_%2833657535532%29.jpg/500px-Glass_of_Milk_%2833657535532%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "chana_dal": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Chickpea_BNC.jpg/500px-Chickpea_BNC.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "feeding_bottle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/Infant_formula.jpg/500px-Infant_formula.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "wired_mouse": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/22/3-Tasten-Maus_Microsoft.jpg/500px-3-Tasten-Maus_Microsoft.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "brass_bell": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/62/Sabarimala_2.jpg/500px-Sabarimala_2.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "cheese_slices": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Eru_goudkuipje_sambal.jpg/500px-Eru_goudkuipje_sambal.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "sunflower_oil": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Sunflower_sky_backdrop.jpg/500px-Sunflower_sky_backdrop.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "mustard_oil": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ee/Mustard_oil_extraction.webm/500px-Mustard_oil_extraction.webm.jpg",
  "chilli_powder": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/50/Bowl_of_chili.jpg/500px-Bowl_of_chili.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "cow_ghee": "https://images.openfoodfacts.org/images/products/890/600/102/3043/front_en.6.400.jpg",
  "black_pepper": "https://upload.wikimedia.org/wikipedia/commons/f/fd/Piper_nigrum_-_K%C3%B6hler%E2%80%93s_Medizinal-Pflanzen-107.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "khatta_meetha": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f1/Salt_lassi.jpg/500px-Salt_lassi.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "makhana": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/Leptosomus_discolor_3402120_%28cropped%29.jpg/500px-Leptosomus_discolor_3402120_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "peanuts": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a4/Arachis_hypogaea_-_K%C3%B6hler%E2%80%93s_Medizinal-Pflanzen-163.jpg/500px-Arachis_hypogaea_-_K%C3%B6hler%E2%80%93s_Medizinal-Pflanzen-163.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "choco_chip_cookies": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b4/Choco_chip_cookie.png/500px-Choco_chip_cookie.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "kitkat": "https://images.openfoodfacts.org/images/products/000/004/005/2403/front_en.287.400.jpg",
  "fanta": "https://images.openfoodfacts.org/images/products/544/900/005/2926/front_en.83.400.jpg",
  "maaza": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/80/15-09-26-RalfR-WLC-0084.jpg/500px-15-09-26-RalfR-WLC-0084.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "masala_oats": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/A_Pint_of_English_Imperial_Stout.png/500px-A_Pint_of_English_Imperial_Stout.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "fruit_jam": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/Strawberry_jam_%28home_preservation%29.jpg/500px-Strawberry_jam_%28home_preservation%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "peanut_butter": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/11/2020-03-24_20_57_22_An_open_jar_of_Skippy_Creamy_Peanut_Butter_in_the_Dulles_section_of_Sterling%2C_Loudoun_County%2C_Virginia.jpg/500px-2020-03-24_20_57_22_An_open_jar_of_Skippy_Creamy_Peanut_Butter_in_the_Dulles_section_of_Sterling%2C_Loudoun_County%2C_Virginia.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "tomato_soup": "https://images.openfoodfacts.org/images/products/500/015/706/2673/front_en.70.400.jpg",
  "handwash": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9b/Handmade_soap_cropped_and_simplified.jpg/500px-Handmade_soap_cropped_and_simplified.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "clinic_shampoo": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e3/Bouteille.jpg/500px-Bouteille.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "deo_spray": "https://upload.wikimedia.org/wikipedia/commons/4/42/Old_spice_deodorant_body_spray.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "coconut_oil": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/Cocos_nucifera_-_K%C3%B6hler%E2%80%93s_Medizinal-Pflanzen-187.jpg/500px-Cocos_nucifera_-_K%C3%B6hler%E2%80%93s_Medizinal-Pflanzen-187.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "petroleum_jelly": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/33/White_Petrolatum1.jpg/500px-White_Petrolatum1.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "micellar_water": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Cosmetics.JPG/500px-Cosmetics.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "sunscreen": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/67/Pipefitter_welder_kutzo.jpg/500px-Pipefitter_welder_kutzo.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "face_wash": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1e/Skin_care_cosmetics.jpg/500px-Skin_care_cosmetics.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "compact_powder": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/95/Foundation_%28cosmetics%29.jpg/500px-Foundation_%28cosmetics%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "lip_balm": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/Homemade_lip_balm.jpg/500px-Homemade_lip_balm.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "rose_water": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e6/Rosa_rubiginosa_1.jpg/500px-Rosa_rubiginosa_1.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "cerelac": "https://images.openfoodfacts.org/images/products/841/010/018/1523/front_en.11.400.jpg",
  "baby_powder": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/91/Talc-177589.jpg/500px-Talc-177589.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "baby_wash": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/57/Zusammengelegte_Handt%C3%BCcher.jpg/500px-Zusammengelegte_Handt%C3%BCcher.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "baby_shampoo": "https://upload.wikimedia.org/wikipedia/commons/5/50/Baby_With_Cradle_Cap.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "diaper_xl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d8/Disposablediaper.JPG/500px-Disposablediaper.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "rash_cream": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0f/Osteopathic_first_aids_to_the_sick_-_written_for_the_sick_people_%281906%29_%2814780342961%29.jpg/500px-Osteopathic_first_aids_to_the_sick_-_written_for_the_sick_people_%281906%29_%2814780342961%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "dishwash_gel": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Afwasmiddel.jpg/500px-Afwasmiddel.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "glass_cleaner": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ac/Bottle_Can.jpg/500px-Bottle_Can.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "liquid_detergent": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0e/Unilever_Distributionszentrum_Mannheim.jpg/500px-Unilever_Distributionszentrum_Mannheim.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "fabric_softener": "https://images.openfoodfacts.org/images/products/345/060/102/8632/front_fr.3.400.jpg",
  "scrub_pad": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/85/Sponges_in_Caribbean_Sea%2C_Cayman_Islands.jpg/500px-Sponges_in_Caribbean_Sea%2C_Cayman_Islands.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "mosquito_liquid": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1a/%C3%93leo_de_citronela.jpg/500px-%C3%93leo_de_citronela.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "glass_bowl": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/Fassade_Wilhelmstrasse_65%2C_Berlin-Mitte%2C_160417%2C_ako.jpg/500px-Fassade_Wilhelmstrasse_65%2C_Berlin-Mitte%2C_160417%2C_ako.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "electric_kettle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c8/Bernadotte_Wasserkessel.jpg/500px-Bernadotte_Wasserkessel.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "aluminium_foil": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0d/30C3_TinFoil-Hat_%28cropped%29.jpg/500px-30C3_TinFoil-Hat_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "cling_wrap": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Wasteful_Food_Packaging%2C_Japan.jpg/500px-Wasteful_Food_Packaging%2C_Japan.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "kitchen_towel": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Gong_fu_cha.jpg/500px-Gong_fu_cha.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "pooja_ghee": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/44/Group_of_ancient_hellenistic_an_roan_oil_lamps.jpg/500px-Group_of_ancient_hellenistic_an_roan_oil_lamps.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "dhoop_sticks": "https://upload.wikimedia.org/wikipedia/commons/2/29/R%C3%B6kelse_SSB_Helga_Trefaldighet_gif.gif?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "clay_diya": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c2/R%C4%81ma_slays_R%C4%81va%E1%B9%87a.png/500px-R%C4%81ma_slays_R%C4%81va%E1%B9%87a.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "loban_cups": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c8/Kemenyan_110112-11054_tdp.jpg/500px-Kemenyan_110112-11054_tdp.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "glue_bottle": "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/57/PVA.svg/500px-PVA.svg.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "cello_tape": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Duct-tape.jpg/500px-Duct-tape.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "highlighters": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/03-BICcristal2008-03-26.jpg/500px-03-BICcristal2008-03-26.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "geometry_box": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Frank_Stella%2C_Baltimore_Sun_1976.jpg/500px-Frank_Stella%2C_Baltimore_Sun_1976.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "aa_batteries": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/21/Alkali_battery_5.jpg/500px-Alkali_battery_5.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "usb_pendrive": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/17/SanDisk-Cruzer-USB-4GB-ThumbDrive.jpg/500px-SanDisk-Cruzer-USB-4GB-ThumbDrive.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "usbc_cable": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Displayport-cable.jpg/500px-Displayport-cable.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "wireless_mouse": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9f/Apple_Mighty_Mouse_Wireless_in_perspective.jpg/500px-Apple_Mighty_Mouse_Wireless_in_perspective.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "neckband_earbuds": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/S%C5%82uchawki_referencyjne_K-701_firmy_AKG.jpg/500px-S%C5%82uchawki_referencyjne_K-701_firmy_AKG.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "desk_lamp": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b6/Artemide_Tolomeo_%285950584089%29.jpg/500px-Artemide_Tolomeo_%285950584089%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "band_aid": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c0/BandAid.jpg/500px-BandAid.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "vaporub": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Tigerbalm.jpg/500px-Tigerbalm.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "antacid_tablets": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/Pharmaceutical_Blister_Pack_b.png/500px-Pharmaceutical_Blister_Pack_b.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "pain_spray": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/83/Wildfire_smoke_aerosol.jpg/500px-Wildfire_smoke_aerosol.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "oximeter": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4f/PPG.PNG/500px-PPG.PNG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "pedigree_dog": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Dog_food_in_a_bowl.jpg/500px-Dog_food_in_a_bowl.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "puppy_kibble": "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b7/Puppy_mill02.jpg/500px-Puppy_mill02.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "dog_bones": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/Samojed00.jpg/500px-Samojed00.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "cat_wet_food": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/39/Gastrointestinal_Haiball_cat_dry_food_%28Royal_Canin%29.jpg/500px-Gastrointestinal_Haiball_cat_dry_food_%28Royal_Canin%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "chicken_breast": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/Chicken_Kiev_-_Ukrainian_East_Village_restaurant.jpg/500px-Chicken_Kiev_-_Ukrainian_East_Village_restaurant.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "chicken_drumsticks": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a8/Kentucky_Fried_Chicken_%28Tallulah%2C_Louisiana%29_01.jpg/500px-Kentucky_Fried_Chicken_%28Tallulah%2C_Louisiana%29_01.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "mutton_cut": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Lamb_meat_%281%29.jpg/500px-Lamb_meat_%281%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "pomfret_fish": "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/65/Peprilus_paru.jpg/500px-Peprilus_paru.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "king_fish": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/92/Trachurus_declivis.jpg/500px-Trachurus_declivis.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "potato_smiles": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/Latkas.jpg/500px-Latkas.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "sweet_corn": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/79/VegCorn.jpg/500px-VegCorn.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "veg_patty": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/%D7%94%D7%9E%D7%91%D7%95%D7%A8%D7%92%D7%A8_%D7%98%D7%91%D7%A2%D7%95%D7%A0%D7%99.jpg/500px-%D7%94%D7%9E%D7%91%D7%95%D7%A8%D7%92%D7%A8_%D7%98%D7%91%D7%A2%D7%95%D7%A0%D7%99.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "chicken_nuggets": "https://images.openfoodfacts.org/images/products/500/011/612/3919/front_en.16.400.jpg",
  "frozen_paratha": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/2020-05-08_19_34_28_Chapati_being_made_in_a_pan_in_the_Franklin_Farm_section_of_Oak_Hill%2C_Fairfax_County%2C_Virginia.jpg/500px-2020-05-08_19_34_28_Chapati_being_made_in_a_pan_in_the_Franklin_Farm_section_of_Oak_Hill%2C_Fairfax_County%2C_Virginia.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "cheese_nuggets": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/CRW_6201_%28525569465%29.jpg/500px-CRW_6201_%28525569465%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "vanilla_icecream": "https://images.openfoodfacts.org/images/products/376/003/998/2056/front_fr.86.400.jpg",
  "track_pants": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/Carolina_Herrera_AW14_12.jpg/500px-Carolina_Herrera_AW14_12.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "cotton_kurti": "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/Kurta_traditional_front_sandalwood_buttons.jpg/500px-Kurta_traditional_front_sandalwood_buttons.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "handkerchief": "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Hankycode.jpg/500px-Hankycode.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "sports_cap": "https://upload.wikimedia.org/wikipedia/commons/5/58/Basecap_New_York_Yankees.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "hoodie": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/25/Hoodie_Allen_2013.png/500px-Hoodie_Allen_2013.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "denim_jeans": "https://upload.wikimedia.org/wikipedia/commons/5/5a/Jeans.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "smart_bulb": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7b/Light-bulbs.jpg/500px-Light-bulbs.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "padlock": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Coat_of_arms_of_Quebec_%28without_crown%29.svg/500px-Coat_of_arms_of_Quebec_%28without_crown%29.svg.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "claw_hammer": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1f/Doc_Watson_1994.jpg/500px-Doc_Watson_1994.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "wall_hooks": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0a/Captain_Hook.PNG/500px-Captain_Hook.PNG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "door_stopper": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/Rammstein_at_Wacken_Open_Air_2013_06.jpg/500px-Rammstein_at_Wacken_Open_Air_2013_06.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "dumbbells": "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ec/M27_-_Noao-m27.jpg/500px-M27_-_Noao-m27.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "hand_gripper": "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/df/Pneumatic_Gripper_Arm.jpg/500px-Pneumatic_Gripper_Arm.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "gym_shaker": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fb/Kraft_Dinner_Mac_Cheese_%28crop%29.jpg/500px-Kraft_Dinner_Mac_Cheese_%28crop%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "shuttlecock": "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fd/Olympics_2012_Mixed_Doubles_Final.jpg/500px-Olympics_2012_Mixed_Doubles_Final.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "knee_sleeve": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Flickr_-_The_U.S._Army_-_U.S._Army_World_Class_Athlete_Program_Paralympic.jpg/500px-Flickr_-_The_U.S._Army_-_U.S._Army_World_Class_Athlete_Program_Paralympic.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "uno_cards": "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0a/Uno_Extreme.jpg/500px-Uno_Extreme.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "monopoly_game": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/Monopoly_board_on_white_bg.jpg/500px-Monopoly_board_on_white_bg.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "ludo_board": "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/Ludo-3.jpg/500px-Ludo-3.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "diecast_car": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Berlin_Detmolder_Strasse_31.05.2015_15-35-56.JPG/500px-Berlin_Detmolder_Strasse_31.05.2015_15-35-56.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "crayons_set": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/Crayones_cera.jpg/500px-Crayones_cera.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "basketball_toy": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/26/USA_vs._China_Mens_Basketball_-_Beijing_2008_Olympic_Games_%282751923597%29.jpg/500px-USA_vs._China_Mens_Basketball_-_Beijing_2008_Olympic_Games_%282751923597%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "car_phone_stand": "https://thumb.wikimedia.org/wikipedia/en/thumb/0/06/MLS_Building.png/500px-MLS_Building.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "tyre_inflator": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/MAXIMATOR-High-Pressure-Manometer-01a.jpg/500px-MAXIMATOR-High-Pressure-Manometer-01a.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "car_shampoo": "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/2015_K%C5%82odzko%2C_ul._Dusznicka%2C_myjnia_samochodowa_02.jpg/500px-2015_K%C5%82odzko%2C_ul._Dusznicka%2C_myjnia_samochodowa_02.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "helmet_spray": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/93/A_Wide_Variety_Of_Helmets.png/500px-A_Wide_Variety_Of_Helmets.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "convex_mirror": "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Allef_Vinicius_2016-10-20_%28Unsplash%29_%28cropped%29.jpg/500px-Allef_Vinicius_2016-10-20_%28Unsplash%29_%28cropped%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "bungee_cord": "https://upload.wikimedia.org/wikipedia/commons/1/1a/Bill%27s_Bungy_Jump.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail_unscaled",
  "a4_paper": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/PapierformateA0bisA8.jpg/500px-PapierformateA0bisA8.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail",
  "pet_brush": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/97/IndyStands.jpg/500px-IndyStands.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail"
};

const CATALOG_SPECS = [
  [
    "roastery",
    "Fruits & Vegetables",
    "Fresh Fruits",
    "Apple",
    "Shimla Fresh",
    135,
    165,
    "500 g",
    48,
    320,
    "apple",
    "Crisp red apples sourced fresh daily from orchard cold-chains.",
    [
      "apple",
      "fruits",
      "fresh"
    ]
  ],
  [
    "roastery",
    "Fruits & Vegetables",
    "Fresh Fruits",
    "Banana",
    "WayneMart Farms",
    48,
    60,
    "6 pcs",
    64,
    410,
    "banana",
    "Naturally ripened Robusta bananas rich in potassium & fibre.",
    [
      "banana",
      "fruits",
      "fresh"
    ]
  ],
  [
    "roastery",
    "Fruits & Vegetables",
    "Daily Vegetables",
    "Tomato",
    "WayneMart Farms",
    36,
    48,
    "500 g",
    72,
    390,
    "tomato",
    "Firm juicy red hybrid tomatoes ideal for curries and salads.",
    [
      "tomato",
      "vegetables",
      "fresh"
    ]
  ],
  [
    "roastery",
    "Fruits & Vegetables",
    "Daily Vegetables",
    "Fresh Potatoes",
    "WayneMart Farms",
    34,
    42,
    "1 kg",
    95,
    580,
    "potato",
    "Cleaned Agria & Jyoti potatoes ideal for fries, curries, and mash.",
    [
      "potato",
      "vegetables",
      "fresh"
    ]
  ],
  [
    "roastery",
    "Fruits & Vegetables",
    "Daily Vegetables",
    "Red Onions",
    "Nashik Harvest",
    44,
    56,
    "1 kg",
    110,
    650,
    "onion",
    "Crisp pungent dark-red Nashik onions hand-sorted for daily cooking.",
    [
      "onion",
      "vegetables",
      "fresh"
    ]
  ],
  [
    "roastery",
    "Fruits & Vegetables",
    "Seasonal Fruits",
    "Alphonso Mangoes",
    "Ratnagiri Gold",
    299,
    360,
    "2 pcs (~500 g)",
    35,
    310,
    "mango",
    "Naturally ripened carbide-free Alphonso mangoes bursting with sweetness.",
    [
      "mango",
      "alphonso",
      "fruits"
    ]
  ],
  [
    "roastery",
    "Fruits & Vegetables",
    "Fresh Fruits",
    "Pomegranate Bhagwa",
    "WayneMart Farms",
    119,
    145,
    "2 pcs (~500 g)",
    42,
    285,
    "pomegranate",
    "Ruby-red sweet aril pomegranates packed fresh with high antioxidants.",
    [
      "pomegranate",
      "anar",
      "fruits"
    ]
  ],
  [
    "roastery",
    "Fruits & Vegetables",
    "Root Vegetables",
    "Ooty Fresh Carrots",
    "WayneMart Farms",
    42,
    52,
    "500 g",
    68,
    340,
    "carrot",
    "Tender crunchy orange carrots harvested daily for salads and sabzi.",
    [
      "carrot",
      "vegetables",
      "fresh"
    ]
  ],
  [
    "roastery",
    "Fruits & Vegetables",
    "Leafy Greens",
    "Fresh Palak Spinach",
    "HydroFresh Farms",
    29,
    38,
    "250 g Bunch",
    52,
    315,
    "spinach",
    "Triple-washed tender green spinach leaves rich in dietary iron.",
    [
      "spinach",
      "palak",
      "greens"
    ]
  ],
  [
    "roastery",
    "Fruits & Vegetables",
    "Daily Vegetables",
    "Green English Cucumber",
    "WayneMart Farms",
    32,
    40,
    "500 g",
    74,
    375,
    "cucumber",
    "Seedless crunchy cooling cucumbers great for raita and detox salads.",
    [
      "cucumber",
      "kheera",
      "vegetables"
    ]
  ],
  [
    "fresh",
    "Dairy, Bread & Eggs",
    "Milk",
    "Amul Gold Milk",
    "Amul",
    68,
    70,
    "1 Litre",
    55,
    510,
    "amul_milk",
    "Full cream homogenized pasteurized milk with rich taste.",
    [
      "milk",
      "amul",
      "dairy"
    ]
  ],
  [
    "fresh",
    "Dairy, Bread & Eggs",
    "Breads",
    "Brown Bread",
    "Harvest Gold",
    48,
    52,
    "400 g",
    40,
    295,
    "brown_bread",
    "Soft whole-wheat brown bread baked daily with zero added trans fat.",
    [
      "bread",
      "brown bread",
      "breakfast"
    ]
  ],
  [
    "fresh",
    "Dairy, Bread & Eggs",
    "Eggs",
    "Eggs",
    "FarmFresh Poultry",
    72,
    85,
    "6 pcs",
    44,
    380,
    "eggs",
    "Fresh farm table eggs inspected for shell quality and nutrition.",
    [
      "eggs",
      "protein",
      "breakfast"
    ]
  ],
  [
    "fresh",
    "Dairy, Bread & Eggs",
    "Butter & Spreads",
    "Amul Pasteurised Butter",
    "Amul",
    56,
    58,
    "100 g",
    70,
    560,
    "butter",
    "Utterly butterly creamy salted table butter for toast and parathas.",
    [
      "butter",
      "amul",
      "dairy"
    ]
  ],
  [
    "fresh",
    "Dairy, Bread & Eggs",
    "Curd & Yogurt",
    "Amul Masti Dahi Cup",
    "Amul",
    35,
    38,
    "400 g",
    62,
    490,
    "curd_yogurt",
    "Thick probiotic set curd made from toned pasteurized milk.",
    [
      "curd",
      "dahi",
      "yogurt"
    ]
  ],
  [
    "fresh",
    "Dairy, Bread & Eggs",
    "Paneer & Tofu",
    "Amul Malai Paneer Block",
    "Amul",
    89,
    95,
    "200 g",
    54,
    470,
    "paneer",
    "Soft rich fresh malai paneer cubes packed hygienically for curries.",
    [
      "paneer",
      "dairy",
      "protein"
    ]
  ],
  [
    "fresh",
    "Dairy, Bread & Eggs",
    "Cheese",
    "Amul Cheese Slices",
    "Amul",
    140,
    148,
    "200 g (10 Slices)",
    46,
    380,
    "cheese_slices",
    "Individually wrapped rich cheddar milk cheese slices for sandwiches.",
    [
      "cheese",
      "slices",
      "amul"
    ]
  ],
  [
    "fresh",
    "Dairy, Bread & Eggs",
    "Breads",
    "English Oven White Bread",
    "English Oven",
    45,
    50,
    "400 g",
    58,
    430,
    "white_bread",
    "Super-soft crustless-feel milky white sliced sandwich bread.",
    [
      "bread",
      "white bread",
      "bakery"
    ]
  ],
  [
    "fresh",
    "Dairy, Bread & Eggs",
    "Milk",
    "Amul Taaza Toned Milk",
    "Amul",
    54,
    56,
    "1 Litre Tetrapak",
    80,
    610,
    "toned_milk",
    "UHT treated double-toned low-fat milk with zero preservatives.",
    [
      "milk",
      "toned milk",
      "dairy"
    ]
  ],
  [
    "fresh",
    "Dairy, Bread & Eggs",
    "Dairy Drinks",
    "Mother Dairy Sweet Lassi",
    "Mother Dairy",
    25,
    25,
    "200 ml",
    66,
    360,
    "lassi",
    "Chilled refreshing creamy Punjabi yogurt lassi ready to sip.",
    [
      "lassi",
      "buttermilk",
      "dairy"
    ]
  ],
  [
    "roastery",
    "Atta, Rice & Dal",
    "Flour & Atta",
    "Aashirvaad Atta",
    "Aashirvaad",
    289,
    325,
    "5 kg",
    34,
    420,
    "atta",
    "100% pure MP Sharbati whole-wheat chalki atta for soft rotis.",
    [
      "atta",
      "flour",
      "staples"
    ]
  ],
  [
    "roastery",
    "Atta, Rice & Dal",
    "Basmati Rice",
    "India Gate Basmati Rice",
    "India Gate",
    245,
    299,
    "1 kg",
    38,
    355,
    "basmati_rice",
    "Aged aromatic extra-long slender basmati rice for biryanis.",
    [
      "rice",
      "basmati",
      "staples"
    ]
  ],
  [
    "roastery",
    "Atta, Rice & Dal",
    "Pulses & Dal",
    "Toor Dal",
    "Tata Sampann",
    168,
    195,
    "1 kg",
    46,
    310,
    "toor_dal",
    "Unpolished aromatic yellow arhar toor dal packed in hygienic pouches.",
    [
      "dal",
      "toor dal",
      "pulses"
    ]
  ],
  [
    "roastery",
    "Atta, Rice & Dal",
    "Flours",
    "Fortune Besan",
    "Fortune",
    115,
    130,
    "1 kg",
    48,
    330,
    "besan",
    "Fine aromatic 100% chana dal chickpea flour for pakoras and sweets.",
    [
      "besan",
      "flour",
      "staples"
    ]
  ],
  [
    "roastery",
    "Atta, Rice & Dal",
    "Pulses & Dal",
    "Tata Sampann Moong Dal",
    "Tata Sampann",
    148,
    175,
    "1 kg",
    42,
    295,
    "moong_dal",
    "Unpolished split yellow moong dal high in protein and easy to digest.",
    [
      "moong dal",
      "dal",
      "pulses"
    ]
  ],
  [
    "roastery",
    "Atta, Rice & Dal",
    "Pulses & Dal",
    "Organic Tattva Chana Dal",
    "Organic Tattva",
    129,
    155,
    "1 kg",
    39,
    265,
    "chana_dal",
    "Sortex cleaned farm-fresh split Bengal gram chana dal.",
    [
      "chana dal",
      "pulses",
      "staples"
    ]
  ],
  [
    "roastery",
    "Atta, Rice & Dal",
    "Rice Products",
    "Fortune Indori Thick Poha",
    "Fortune",
    58,
    68,
    "500 g",
    64,
    410,
    "poha",
    "Crispy flattened rice flakes ideal for quick morning kanda poha.",
    [
      "poha",
      "breakfast",
      "rice"
    ]
  ],
  [
    "roastery",
    "Atta, Rice & Dal",
    "Daily Rice",
    "India Gate Sona Masoori Rice",
    "India Gate",
    349,
    410,
    "5 kg",
    28,
    290,
    "sona_masoori",
    "Lightweight aromatic everyday white steamed sona masoori rice.",
    [
      "rice",
      "sona masoori",
      "staples"
    ]
  ],
  [
    "roastery",
    "Atta, Rice & Dal",
    "Rava & Sooji",
    "Rajdhani Fine Sooji Rava",
    "Rajdhani",
    42,
    48,
    "500 g",
    55,
    305,
    "sooji_rava",
    "Clean golden semolina granules for upma, halwa and idli batter.",
    [
      "sooji",
      "rava",
      "semolina"
    ]
  ],
  [
    "roastery",
    "Atta, Rice & Dal",
    "Pulses & Dal",
    "Tata Sampann Red Rajma",
    "Tata Sampann",
    165,
    190,
    "1 kg",
    36,
    275,
    "rajma",
    "Rich Kashmir Chitra & red kidney beans for authentic rajma chawal.",
    [
      "rajma",
      "kidney beans",
      "pulses"
    ]
  ],
  [
    "roastery",
    "Masala & Cooking Essentials",
    "Blended Spices",
    "MDH Garam Masala",
    "MDH",
    92,
    98,
    "100 g",
    52,
    275,
    "garam_masala",
    "Signature balanced roast of Indian aromatic spices.",
    [
      "masala",
      "mdh",
      "spices"
    ]
  ],
  [
    "roastery",
    "Masala & Cooking Essentials",
    "Powdered Spices",
    "Everest Turmeric Powder",
    "Everest",
    64,
    72,
    "200 g",
    58,
    290,
    "turmeric",
    "High-curcumin pure golden haldi powder for everyday cooking.",
    [
      "turmeric",
      "haldi",
      "spices"
    ]
  ],
  [
    "roastery",
    "Masala & Cooking Essentials",
    "Salt & Sugar",
    "Tata Salt",
    "Tata",
    28,
    30,
    "1 kg",
    90,
    620,
    "salt",
    "Vacuum evaporated iodised pure white crystal salt.",
    [
      "salt",
      "tata salt",
      "essentials"
    ]
  ],
  [
    "roastery",
    "Masala & Cooking Essentials",
    "Edible Oils",
    "Fortune Sunlite Sunflower Oil",
    "Fortune",
    142,
    165,
    "1 Litre Pouch",
    68,
    520,
    "sunflower_oil",
    "Light heart-friendly refined sunflower oil rich in vitamin E.",
    [
      "oil",
      "sunflower oil",
      "cooking"
    ]
  ],
  [
    "roastery",
    "Masala & Cooking Essentials",
    "Edible Oils",
    "Fortune Kachi Ghani Mustard Oil",
    "Fortune",
    168,
    195,
    "1 Litre Bottle",
    48,
    390,
    "mustard_oil",
    "Cold-pressed pungent mustard cooking oil with natural aroma.",
    [
      "mustard oil",
      "cooking oil",
      "essentials"
    ]
  ],
  [
    "roastery",
    "Masala & Cooking Essentials",
    "Powdered Spices",
    "Everest Kashmiri Lal Mirch",
    "Everest",
    95,
    108,
    "100 g",
    54,
    345,
    "chilli_powder",
    "Vibrant mild-heat red Kashmiri chilli powder for natural curry colour.",
    [
      "chilli powder",
      "lal mirch",
      "spices"
    ]
  ],
  [
    "roastery",
    "Masala & Cooking Essentials",
    "Powdered Spices",
    "Catch Coriander Dhania Powder",
    "Catch",
    48,
    56,
    "200 g",
    60,
    315,
    "coriander_powder",
    "Freshly cold-ground roasted coriander seeds for aromatic gravies.",
    [
      "coriander powder",
      "dhania",
      "spices"
    ]
  ],
  [
    "roastery",
    "Masala & Cooking Essentials",
    "Whole Spices",
    "Tata Sampann Whole Cumin",
    "Tata Sampann",
    125,
    145,
    "100 g",
    46,
    285,
    "cumin_seeds",
    "Sortex cleaned bold jeera whole cumin seeds with high essential oils.",
    [
      "cumin",
      "jeera",
      "spices"
    ]
  ],
  [
    "roastery",
    "Masala & Cooking Essentials",
    "Ghee & Vanaspati",
    "Amul Pure Cow Ghee",
    "Amul",
    325,
    345,
    "500 ml",
    40,
    445,
    "cow_ghee",
    "Rich granular pure cow clarified butter packed in airtight jar.",
    [
      "ghee",
      "cow ghee",
      "amul"
    ]
  ],
  [
    "roastery",
    "Masala & Cooking Essentials",
    "Whole Spices",
    "Catch Whole Black Pepper",
    "Catch",
    145,
    165,
    "100 g",
    42,
    260,
    "black_pepper",
    "Bold Malabar black kali mirch peppercorns in aroma-lock jar.",
    [
      "black pepper",
      "kali mirch",
      "spices"
    ]
  ],
  [
    "fresh",
    "Snacks & Munchies",
    "Chips & Crisps",
    "Lay's Classic Chips",
    "Lay's",
    20,
    20,
    "50 g",
    85,
    540,
    "lays_chips",
    "Crispy golden classic salted potato chips for anytime crunch.",
    [
      "chips",
      "lays",
      "snacks"
    ]
  ],
  [
    "fresh",
    "Snacks & Munchies",
    "Puffs & Extruded",
    "Kurkure Masala Munch",
    "Kurkure",
    20,
    20,
    "75 g",
    82,
    495,
    "kurkure",
    "Crunchy spiced rice and corn puffs with bold masala flavour.",
    [
      "kurkure",
      "snacks",
      "masala"
    ]
  ],
  [
    "fresh",
    "Snacks & Munchies",
    "Namkeen",
    "Haldiram Aloo Bhujia",
    "Haldiram's",
    55,
    60,
    "200 g",
    50,
    340,
    "aloo_bhujia",
    "Traditional crispy potato sev namkeen tossed with aromatic spices.",
    [
      "bhujia",
      "haldiram",
      "namkeen"
    ]
  ],
  [
    "fresh",
    "Snacks & Munchies",
    "Chips & Crisps",
    "Lay's India's Magic Masala",
    "Lay's",
    20,
    20,
    "50 g",
    110,
    690,
    "masala_chips",
    "Blue pack cult-favourite spiced tangy masala crispy potato chips.",
    [
      "lays",
      "masala chips",
      "snacks"
    ]
  ],
  [
    "fresh",
    "Snacks & Munchies",
    "Nachos & Corn",
    "Doritos Nacho Cheese Tortilla",
    "Doritos",
    50,
    50,
    "82.5 g",
    62,
    415,
    "nachos",
    "Bold triangular toasted corn chips dusted with savoury cheese seasoning.",
    [
      "nachos",
      "doritos",
      "snacks"
    ]
  ],
  [
    "fresh",
    "Snacks & Munchies",
    "Namkeen",
    "Haldiram Khatta Meetha",
    "Haldiram's",
    50,
    55,
    "200 g",
    74,
    460,
    "khatta_meetha",
    "Classic sweet-tangy mixture of boondi, sev, rice puffs and peanuts.",
    [
      "namkeen",
      "khatta meetha",
      "haldiram"
    ]
  ],
  [
    "fresh",
    "Snacks & Munchies",
    "Popcorn",
    "Act II Golden Sizzle Popcorn",
    "Act II",
    35,
    40,
    "90 g",
    85,
    480,
    "popcorn",
    "Hot theatre-style buttery salted ready popcorn in 3 minutes.",
    [
      "popcorn",
      "act ii",
      "snacks"
    ]
  ],
  [
    "fresh",
    "Snacks & Munchies",
    "Chips & Crisps",
    "Pringles Sour Cream & Onion",
    "Pringles",
    105,
    120,
    "107 g Can",
    45,
    375,
    "pringles_chips",
    "Stacked curved potato crisps seasoned with zesty sour cream & onion.",
    [
      "pringles",
      "chips",
      "crisps"
    ]
  ],
  [
    "fresh",
    "Snacks & Munchies",
    "Healthy Snacks",
    "Farmley Peri Peri Makhana",
    "Farmley",
    99,
    120,
    "60 g",
    48,
    320,
    "makhana",
    "Lightly olive-oil roasted crunchy fox nuts sprinkled with peri peri spice.",
    [
      "makhana",
      "healthy snacks",
      "fox nuts"
    ]
  ],
  [
    "fresh",
    "Snacks & Munchies",
    "Nuts & Peanuts",
    "Haldiram Salted Peanuts",
    "Haldiram's",
    45,
    50,
    "200 g",
    66,
    390,
    "peanuts",
    "Crispy skinless roasted salted singdana peanuts for tea time.",
    [
      "peanuts",
      "singdana",
      "snacks"
    ]
  ],
  [
    "fresh",
    "Biscuits, Chocolates & Sweets",
    "Glucose Biscuits",
    "Parle-G",
    "Parle",
    25,
    25,
    "250 g",
    95,
    590,
    "parle_g",
    "Iconic golden wheat tea-time glucose biscuits packed fresh.",
    [
      "parle-g",
      "biscuits",
      "snacks"
    ]
  ],
  [
    "fresh",
    "Biscuits, Chocolates & Sweets",
    "Milk Chocolates",
    "Cadbury Dairy Milk",
    "Cadbury",
    45,
    50,
    "52 g",
    70,
    520,
    "dairy_milk",
    "Velvety smooth milk chocolate bar crafted with rich cocoa.",
    [
      "chocolate",
      "cadbury",
      "sweets"
    ]
  ],
  [
    "fresh",
    "Biscuits, Chocolates & Sweets",
    "Cream Biscuits",
    "Oreo",
    "Cadbury Oreo",
    35,
    40,
    "120 g",
    68,
    460,
    "oreo",
    "Dark chocolate wafer biscuits with classic sweet vanilla creme filling.",
    [
      "oreo",
      "cookies",
      "biscuits"
    ]
  ],
  [
    "fresh",
    "Biscuits, Chocolates & Sweets",
    "Cookies",
    "Britannia Good Day Butter",
    "Britannia",
    40,
    45,
    "250 g",
    82,
    510,
    "butter_cookies",
    "Melt-in-mouth golden baked butter cookies speckled with cashew crunch.",
    [
      "good day",
      "butter cookies",
      "biscuits"
    ]
  ],
  [
    "fresh",
    "Biscuits, Chocolates & Sweets",
    "Filled Biscuits",
    "Sunfeast Dark Fantasy Choco Fills",
    "Sunfeast",
    120,
    145,
    "300 g",
    56,
    440,
    "dark_fantasy",
    "Crispy crust biscuit enclosing molten Belgian dark chocolate centre.",
    [
      "dark fantasy",
      "cookies",
      "chocolate"
    ]
  ],
  [
    "fresh",
    "Biscuits, Chocolates & Sweets",
    "Cookies",
    "Unibic Choco Chip Cookies",
    "Unibic",
    45,
    55,
    "150 g",
    52,
    340,
    "choco_chip_cookies",
    "Loaded oven-fresh crunchy cookies packed with real choco chips.",
    [
      "choco chip",
      "cookies",
      "unibic"
    ]
  ],
  [
    "fresh",
    "Biscuits, Chocolates & Sweets",
    "Wafer Chocolates",
    "Nestle KitKat 4 Finger",
    "Nestle",
    30,
    30,
    "38.5 g",
    96,
    595,
    "kitkat",
    "Crispy multi-layer baked wafer fingers coated in smooth milk chocolate.",
    [
      "kitkat",
      "chocolate",
      "wafer"
    ]
  ],
  [
    "fresh",
    "Biscuits, Chocolates & Sweets",
    "Chocolates",
    "Cadbury Fuse Caramel Peanut Bar",
    "Cadbury",
    45,
    45,
    "45 g",
    70,
    425,
    "caramel_chocolate",
    "Crunchy peanut caramel fudge bar smothered in Dairy Milk chocolate.",
    [
      "fuse",
      "cadbury",
      "chocolate"
    ]
  ],
  [
    "fresh",
    "Biscuits, Chocolates & Sweets",
    "Indian Sweets",
    "Haldiram Gulab Jamun Tin",
    "Haldiram's",
    215,
    250,
    "1 kg Tin",
    28,
    295,
    "gulab_jamun",
    "Soft khoya melt-in-mouth gulab jamuns dipped in cardamom rose syrup.",
    [
      "gulab jamun",
      "mithai",
      "sweets"
    ]
  ],
  [
    "fresh",
    "Biscuits, Chocolates & Sweets",
    "Indian Sweets",
    "Haldiram Desi Ghee Soan Papdi",
    "Haldiram's",
    135,
    160,
    "500 g",
    36,
    330,
    "soan_papdi",
    "Flaky cardamom-pistachio festive sweet crafted with pure cow ghee.",
    [
      "soan papdi",
      "sweets",
      "haldiram"
    ]
  ],
  [
    "fresh",
    "Cold Drinks & Beverages",
    "Soft Drinks",
    "Coca-Cola",
    "Coca-Cola",
    40,
    40,
    "750 ml",
    76,
    510,
    "coca_cola",
    "Sparkling chilled classic cola refreshment bottle.",
    [
      "cola",
      "coke",
      "drinks"
    ]
  ],
  [
    "fresh",
    "Cold Drinks & Beverages",
    "Lemon & Lime Fizz",
    "Sprite",
    "Sprite",
    40,
    40,
    "750 ml",
    74,
    480,
    "sprite",
    "Crisp clear lemon-lime sparkling refresher chilled for delivery.",
    [
      "sprite",
      "soda",
      "drinks"
    ]
  ],
  [
    "fresh",
    "Cold Drinks & Beverages",
    "Fruit Juices",
    "Real Mango Juice",
    "Real Activ",
    110,
    125,
    "1 Litre",
    42,
    315,
    "mango_juice",
    "Rich Alphonso mango nectar beverage in resealable carton.",
    [
      "mango",
      "juice",
      "beverages"
    ]
  ],
  [
    "fresh",
    "Cold Drinks & Beverages",
    "Soft Drinks",
    "Pepsi Cold Drink Can",
    "Pepsi",
    40,
    40,
    "300 ml",
    90,
    520,
    "pepsi",
    "Chilled refreshing classic Pepsi fizzy cola grab-and-go can.",
    [
      "pepsi",
      "cola",
      "cold drink"
    ]
  ],
  [
    "fresh",
    "Cold Drinks & Beverages",
    "Soft Drinks",
    "Thums Up Strong Cola",
    "Thums Up",
    40,
    40,
    "750 ml",
    88,
    560,
    "thums_up",
    "Bold thunderous spicy fizzy cola chilled for house parties & meals.",
    [
      "thums up",
      "cola",
      "soda"
    ]
  ],
  [
    "fresh",
    "Cold Drinks & Beverages",
    "Fruit Fizz",
    "Fanta Orange Flavoured Drink",
    "Fanta",
    40,
    40,
    "750 ml",
    72,
    430,
    "fanta",
    "Bright sparkling sweet tangy orange refresher served ice cold.",
    [
      "fanta",
      "orange soda",
      "cold drink"
    ]
  ],
  [
    "fresh",
    "Cold Drinks & Beverages",
    "Fruit Juices",
    "Maaza Mango Drink",
    "Maaza",
    42,
    45,
    "600 ml",
    78,
    490,
    "maaza",
    "Thick pulpy ripe mango favourite drink packed with real mango pulp.",
    [
      "maaza",
      "mango drink",
      "juice"
    ]
  ],
  [
    "fresh",
    "Cold Drinks & Beverages",
    "Energy Drinks",
    "Red Bull Energy Drink",
    "Red Bull",
    125,
    125,
    "250 ml Can",
    64,
    460,
    "red_bull",
    "Vitalizing taurine & B-vitamin energy drink served chilled.",
    [
      "red bull",
      "energy drink",
      "beverages"
    ]
  ],
  [
    "fresh",
    "Cold Drinks & Beverages",
    "Packaged Water",
    "Bisleri Mineral Drinking Water",
    "Bisleri",
    20,
    20,
    "1 Litre",
    140,
    820,
    "water_bottle",
    "10-step purified balanced-mineral safe packaged drinking water.",
    [
      "bisleri",
      "water",
      "drinks"
    ]
  ],
  [
    "fresh",
    "Cold Drinks & Beverages",
    "Fruit Juices",
    "Tropicana 100% Mixed Fruit Juice",
    "Tropicana",
    115,
    130,
    "1 Litre",
    44,
    325,
    "mixed_fruit_juice",
    "Blend of apple, pineapple, guava and mango juice with zero added sugar.",
    [
      "tropicana",
      "juice",
      "beverages"
    ]
  ],
  [
    "fresh",
    "Breakfast & Instant Food",
    "Instant Noodles",
    "Maggi Noodles",
    "Maggi",
    56,
    60,
    "280 g (Pack of 4)",
    88,
    640,
    "maggi",
    "2-minute masala instant noodles with signature tastemaker.",
    [
      "maggi",
      "noodles",
      "instant"
    ]
  ],
  [
    "fresh",
    "Breakfast & Instant Food",
    "Breakfast Cereals",
    "Kellogg's Corn Flakes",
    "Kellogg's",
    195,
    220,
    "475 g",
    35,
    285,
    "corn_flakes",
    "Golden toasted crunchy corn flakes enriched with vitamins and iron.",
    [
      "corn flakes",
      "breakfast",
      "cereal"
    ]
  ],
  [
    "fresh",
    "Breakfast & Instant Food",
    "Oats & Muesli",
    "Quaker Oats",
    "Quaker",
    185,
    210,
    "1 kg",
    40,
    305,
    "quaker_oats",
    "100% wholegrain rolled oats for high-fibre morning bowls.",
    [
      "oats",
      "quaker",
      "breakfast"
    ]
  ],
  [
    "fresh",
    "Breakfast & Instant Food",
    "Instant Noodles",
    "Sunfeast YiPPee Magic Masala",
    "YiPPee!",
    55,
    60,
    "240 g (Pack of 4)",
    76,
    480,
    "yippee_noodles",
    "Long non-sticky slurpy round noodles with spicy veggie masala pack.",
    [
      "yippee",
      "noodles",
      "instant"
    ]
  ],
  [
    "fresh",
    "Breakfast & Instant Food",
    "Oats & Porridge",
    "Saffola Classic Masala Oats",
    "Saffola",
    165,
    195,
    "400 g",
    48,
    360,
    "masala_oats",
    "High-fibre desi chatpata veggie spiced wholegrain instant oats.",
    [
      "masala oats",
      "saffola",
      "breakfast"
    ]
  ],
  [
    "fresh",
    "Breakfast & Instant Food",
    "Jams & Spreads",
    "Kissan Mixed Fruit Jam",
    "Kissan",
    155,
    175,
    "500 g Glass Jar",
    44,
    385,
    "fruit_jam",
    "Luscious 8-fruit real pulp breakfast bread spread jam.",
    [
      "jam",
      "kissan",
      "breakfast"
    ]
  ],
  [
    "fresh",
    "Breakfast & Instant Food",
    "Nut Butters",
    "Pintola Creamy Peanut Butter",
    "Pintola",
    199,
    235,
    "510 g",
    38,
    355,
    "peanut_butter",
    "30g protein per 100g creamy roasted classic peanut butter.",
    [
      "peanut butter",
      "pintola",
      "protein"
    ]
  ],
  [
    "fresh",
    "Breakfast & Instant Food",
    "Breakfast Cereals",
    "Kellogg's Chocos Moon & Stars",
    "Kellogg's",
    175,
    200,
    "375 g",
    42,
    340,
    "chocos_cereal",
    "Crunchy chocolaty multigrain wheat flakes & shapes kids love.",
    [
      "chocos",
      "cereal",
      "breakfast"
    ]
  ],
  [
    "fresh",
    "Breakfast & Instant Food",
    "Ready Mixes",
    "MTR Instant Rava Idli Mix",
    "MTR",
    110,
    125,
    "500 g",
    46,
    310,
    "rava_idli",
    "Authentic Bengaluru-style fluffy rava idli mix ready in 10 mins.",
    [
      "rava idli",
      "mtr",
      "breakfast"
    ]
  ],
  [
    "fresh",
    "Breakfast & Instant Food",
    "Instant Soups",
    "Knorr Rich Tomato Soup Pack",
    "Knorr",
    60,
    65,
    "51 g (4 Servings)",
    58,
    290,
    "tomato_soup",
    "Real juicy tomato chunks instant comforting evening soup.",
    [
      "soup",
      "knorr",
      "instant"
    ]
  ],
  [
    "wellness",
    "Personal Care",
    "Bath & Body",
    "Dove Soap",
    "Dove",
    199,
    225,
    "3 x 100 g",
    48,
    390,
    "dove_soap",
    "Cream beauty bathing bar with 1/4 moisturizing cream for soft skin.",
    [
      "soap",
      "dove",
      "bath"
    ]
  ],
  [
    "wellness",
    "Personal Care",
    "Hair Care",
    "Head & Shoulders Shampoo",
    "Head & Shoulders",
    295,
    340,
    "340 ml",
    36,
    295,
    "shampoo",
    "Anti-dandruff smooth and silky shampoo for clean scalp care.",
    [
      "shampoo",
      "hair",
      "personal care"
    ]
  ],
  [
    "wellness",
    "Personal Care",
    "Oral Care",
    "Colgate Toothpaste",
    "Colgate",
    115,
    130,
    "200 g",
    62,
    430,
    "toothpaste",
    "MaxFresh cooling crystals anticavity toothpaste for fresh breath.",
    [
      "toothpaste",
      "colgate",
      "oral care"
    ]
  ],
  [
    "wellness",
    "Personal Care",
    "Bath & Body",
    "Dettol Original Germ Soap",
    "Dettol",
    148,
    165,
    "3 x 125 g",
    54,
    410,
    "dettol_soap",
    "Pine-scented daily antibacterial bathing bar protecting skin from germs.",
    [
      "dettol",
      "soap",
      "bath"
    ]
  ],
  [
    "wellness",
    "Personal Care",
    "Hand Care",
    "Lifebuoy Total 10 Handwash Pump",
    "Lifebuoy",
    105,
    119,
    "200 ml",
    58,
    395,
    "handwash",
    "Quick 10-second germ protection foaming liquid handwash dispenser.",
    [
      "handwash",
      "lifebuoy",
      "hygiene"
    ]
  ],
  [
    "wellness",
    "Personal Care",
    "Hair Care",
    "Clinic Plus Strong & Long Shampoo",
    "Clinic Plus",
    210,
    245,
    "355 ml",
    42,
    320,
    "clinic_shampoo",
    "Milk protein hair nourishment shampoo for thick resilient hair.",
    [
      "shampoo",
      "clinic plus",
      "hair care"
    ]
  ],
  [
    "wellness",
    "Personal Care",
    "Oral Care",
    "Sensodyne Rapid Relief Toothpaste",
    "Sensodyne",
    165,
    185,
    "80 g",
    48,
    355,
    "sensodyne",
    "Dentist-recommended instant sensitivity protection fluoride toothpaste.",
    [
      "sensodyne",
      "toothpaste",
      "oral care"
    ]
  ],
  [
    "wellness",
    "Personal Care",
    "Deodorants",
    "Nivea Men Fresh Active Roll-On",
    "Nivea",
    199,
    245,
    "50 ml + Body Spray Combo",
    36,
    285,
    "deo_spray",
    "Ocean extracts 48-hour long-lasting cooling sweat & odour control.",
    [
      "deodorant",
      "nivea",
      "grooming"
    ]
  ],
  [
    "wellness",
    "Personal Care",
    "Hair Oil",
    "Parachute 100% Pure Coconut Oil",
    "Parachute",
    145,
    165,
    "300 ml Bottle",
    64,
    480,
    "coconut_oil",
    "Unrefined naturally filtered pure edible-grade coconut hair oil.",
    [
      "coconut oil",
      "parachute",
      "hair oil"
    ]
  ],
  [
    "wellness",
    "Personal Care",
    "Skin Balm",
    "Vaseline Original Petroleum Jelly",
    "Vaseline",
    79,
    89,
    "100 ml",
    60,
    390,
    "petroleum_jelly",
    "Triple-purified moisture lock skin barrier healing jelly for dry lips & heels.",
    [
      "vaseline",
      "moisturizer",
      "personal care"
    ]
  ],
  [
    "wellness",
    "Beauty & Cosmetics",
    "Lip Care",
    "Lakme Lipstick",
    "Lakme",
    399,
    495,
    "3.6 g",
    28,
    175,
    "lakme_lipstick",
    "Rich pigmented matte lip colour with primer smooth finish.",
    [
      "lipstick",
      "lakme",
      "beauty"
    ]
  ],
  [
    "wellness",
    "Beauty & Cosmetics",
    "Eye Makeup",
    "Maybelline Kajal",
    "Maybelline",
    185,
    210,
    "0.35 g",
    42,
    240,
    "kajal",
    "Smudge-proof 24-hour waterproof deep black colossal kajal.",
    [
      "kajal",
      "eyeliner",
      "beauty"
    ]
  ],
  [
    "wellness",
    "Beauty & Cosmetics",
    "Skin Moisturizer",
    "Nivea Face Cream",
    "Nivea",
    215,
    245,
    "100 ml",
    45,
    265,
    "nivea_cream",
    "Light hydrating non-greasy moisturizer enriched with vitamin E.",
    [
      "nivea",
      "cream",
      "skincare"
    ]
  ],
  [
    "wellness",
    "Beauty & Cosmetics",
    "Cleansers",
    "Garnier Micellar Cleansing Water",
    "Garnier",
    195,
    225,
    "125 ml",
    38,
    290,
    "micellar_water",
    "No-rinse soothing micelle makeup remover & gentle skin cleanser.",
    [
      "micellar water",
      "garnier",
      "skincare"
    ]
  ],
  [
    "wellness",
    "Beauty & Cosmetics",
    "Sun Care",
    "Minimalist SPF 50 Sunscreen",
    "Minimalist",
    379,
    399,
    "50 g",
    34,
    345,
    "sunscreen",
    "Multi-vitamin PA++++ zero-white-cast broad spectrum UV sunscreen.",
    [
      "sunscreen",
      "spf 50",
      "beauty"
    ]
  ],
  [
    "wellness",
    "Beauty & Cosmetics",
    "Face Wash",
    "Himalaya Purifying Neem Face Wash",
    "Himalaya",
    175,
    210,
    "150 ml",
    52,
    460,
    "face_wash",
    "Soap-free neem & turmeric herbal gel face wash for pimple control.",
    [
      "face wash",
      "himalaya",
      "skincare"
    ]
  ],
  [
    "wellness",
    "Beauty & Cosmetics",
    "Serums",
    "Garnier Vitamin C Bright Serum",
    "Garnier",
    449,
    549,
    "30 ml Dropper",
    28,
    310,
    "vitamin_c_serum",
    "30x Vitamin C & niacinamide concentrated glow dropper facial serum.",
    [
      "serum",
      "vitamin c",
      "beauty"
    ]
  ],
  [
    "wellness",
    "Beauty & Cosmetics",
    "Face Makeup",
    "Lakme Radiance Compact Powder",
    "Lakme",
    160,
    185,
    "9 g Natural Pearl",
    36,
    265,
    "compact_powder",
    "Allantoin & vitamin E daily matte brightening pressed face powder.",
    [
      "compact",
      "lakme",
      "makeup"
    ]
  ],
  [
    "wellness",
    "Beauty & Cosmetics",
    "Lip Care",
    "Nivea Cherry Shine Lip Balm",
    "Nivea",
    185,
    220,
    "4.8 g",
    48,
    340,
    "lip_balm",
    "24-hour moisture gloss natural cherry tinted hydrating lip care.",
    [
      "lip balm",
      "nivea",
      "beauty"
    ]
  ],
  [
    "wellness",
    "Beauty & Cosmetics",
    "Toners",
    "Dabur Gulabari Pure Rose Water",
    "Dabur",
    75,
    85,
    "250 ml",
    58,
    395,
    "rose_water",
    "Natural skin toning refreshing cleanser distilled from rose petals.",
    [
      "rose water",
      "gulabari",
      "skincare"
    ]
  ],
  [
    "wellness",
    "Baby Care & Kids",
    "Diapers",
    "Pampers Diapers",
    "Pampers",
    549,
    649,
    "32 Pants (M)",
    30,
    310,
    "diapers",
    "Ultra-soft breathable pants with 12-hour dryness lock.",
    [
      "diapers",
      "pampers",
      "baby"
    ]
  ],
  [
    "wellness",
    "Baby Care & Kids",
    "Baby Skincare",
    "Himalaya Baby Lotion",
    "Himalaya",
    210,
    250,
    "400 ml",
    34,
    215,
    "baby_lotion",
    "Gentle olive oil & almond moisturizing lotion for delicate baby skin.",
    [
      "baby lotion",
      "himalaya",
      "baby"
    ]
  ],
  [
    "wellness",
    "Baby Care & Kids",
    "Baby Wipes",
    "Johnson's Baby Wipes",
    "Johnson's",
    165,
    195,
    "72 Wipes",
    46,
    260,
    "baby_wipes",
    "Extra-mild alcohol-free cleansing skincare wipes for newborns.",
    [
      "wipes",
      "baby",
      "johnsons"
    ]
  ],
  [
    "wellness",
    "Baby Care & Kids",
    "Baby Food",
    "Nestle Cerelac Wheat Apple",
    "Nestle",
    265,
    285,
    "300 g (Stage 1)",
    36,
    320,
    "cerelac",
    "Iron-fortified wholesome wheat-apple infant cereal for 6+ months.",
    [
      "cerelac",
      "baby food",
      "nestle"
    ]
  ],
  [
    "wellness",
    "Baby Care & Kids",
    "Baby Skincare",
    "Johnson's Baby Powder Gentle",
    "Johnson's",
    195,
    225,
    "400 g",
    42,
    310,
    "baby_powder",
    "Clinically mild soothing cornstarch formula keeping baby skin cool.",
    [
      "baby powder",
      "johnsons",
      "baby"
    ]
  ],
  [
    "wellness",
    "Baby Care & Kids",
    "Baby Bath",
    "Sebamed Baby Cleansing Bar / Wash",
    "Sebamed",
    385,
    440,
    "200 ml",
    28,
    245,
    "baby_wash",
    "pH 5.5 tear-free chamomile sugar-tenside newborn gentle body wash.",
    [
      "baby wash",
      "sebamed",
      "baby care"
    ]
  ],
  [
    "wellness",
    "Baby Care & Kids",
    "Baby Hair Care",
    "Himalaya Gentle Baby Shampoo",
    "Himalaya",
    215,
    250,
    "400 ml",
    35,
    275,
    "baby_shampoo",
    "No-tears chickpea & hibiscus softening shampoo for delicate scalps.",
    [
      "baby shampoo",
      "himalaya",
      "baby"
    ]
  ],
  [
    "wellness",
    "Baby Care & Kids",
    "Diapers",
    "MamyPoko Pants Extra Absorb XL",
    "MamyPoko",
    649,
    749,
    "28 Pants (XL)",
    28,
    290,
    "diaper_xl",
    "Crisscross absorbent sheet pants locking wetness up to 12 hours.",
    [
      "diapers",
      "mamypoko",
      "baby"
    ]
  ],
  [
    "wellness",
    "Baby Care & Kids",
    "Feeding Gear",
    "Philips Avent BPA-Free Bottle",
    "Philips Avent",
    349,
    425,
    "260 ml Natural Response",
    22,
    195,
    "feeding_bottle",
    "Anti-colic wide-neck BPA-free infant milk feeding bottle.",
    [
      "feeding bottle",
      "avent",
      "baby"
    ]
  ],
  [
    "wellness",
    "Baby Care & Kids",
    "Diaper Rash Care",
    "Himalaya Diaper Rash Cream",
    "Himalaya",
    135,
    160,
    "50 g",
    44,
    260,
    "rash_cream",
    "Soothing zinc oxide & almond oil protective nappy rash ointment.",
    [
      "rash cream",
      "baby care",
      "himalaya"
    ]
  ],
  [
    "roastery",
    "Cleaning & Household",
    "Laundry Care",
    "Surf Excel Detergent",
    "Surf Excel",
    245,
    280,
    "2 kg",
    38,
    365,
    "surf_excel",
    "Easy Wash detergent powder for tough stain removal in one scoop.",
    [
      "detergent",
      "surf excel",
      "cleaning"
    ]
  ],
  [
    "roastery",
    "Cleaning & Household",
    "Bathroom Cleaners",
    "Harpic Toilet Cleaner",
    "Harpic",
    195,
    225,
    "1 Litre",
    44,
    330,
    "harpic",
    "Power Plus disinfectant gel removing 99.9% germs and limescale.",
    [
      "harpic",
      "toilet cleaner",
      "household"
    ]
  ],
  [
    "roastery",
    "Cleaning & Household",
    "Surface Disinfectants",
    "Lizol Floor Cleaner",
    "Lizol",
    205,
    240,
    "1 Litre",
    42,
    310,
    "lizol",
    "Citrus surface disinfectant liquid leaving floors sparkling clean.",
    [
      "lizol",
      "floor cleaner",
      "cleaning"
    ]
  ],
  [
    "roastery",
    "Cleaning & Household",
    "Dishwashing",
    "Vim Lemon Dishwash Gel Bottle",
    "Vim",
    199,
    225,
    "750 ml",
    58,
    460,
    "dishwash_gel",
    "1-spoon concentrated lime power grease-cutting utensil cleaning gel.",
    [
      "vim",
      "dishwash",
      "cleaning"
    ]
  ],
  [
    "roastery",
    "Cleaning & Household",
    "Laundry Care",
    "Tide Plus Jasmine & Rose Detergent",
    "Tide",
    219,
    255,
    "2 kg Pack",
    46,
    390,
    "detergent_tide",
    "Extra-bright stain lifting enzyme washing powder with jasmine fragrance.",
    [
      "tide",
      "detergent",
      "laundry"
    ]
  ],
  [
    "roastery",
    "Cleaning & Household",
    "Surface Cleaners",
    "Colin Glass & Surface Cleaner",
    "Colin",
    98,
    112,
    "500 ml Spray",
    62,
    415,
    "glass_cleaner",
    "Streak-free shine trigger spray for windows, mirrors, and TV screens.",
    [
      "colin",
      "glass cleaner",
      "household"
    ]
  ],
  [
    "roastery",
    "Cleaning & Household",
    "Laundry Liquids",
    "Ariel Matic Liquid Detergent",
    "Ariel",
    369,
    440,
    "2 Litre Pouch",
    34,
    345,
    "liquid_detergent",
    "Front/top load machine liquid detergent for crisp residue-free wash.",
    [
      "ariel",
      "liquid detergent",
      "laundry"
    ]
  ],
  [
    "roastery",
    "Cleaning & Household",
    "Fabric Care",
    "Comfort After Wash Fabric Conditioner",
    "Comfort",
    215,
    245,
    "860 ml Morning Fresh",
    42,
    330,
    "fabric_softener",
    "Fragrance pearls leaving clothes wrinkle-soft and smelling fresh all day.",
    [
      "comfort",
      "fabric softener",
      "laundry"
    ]
  ],
  [
    "roastery",
    "Cleaning & Household",
    "Scrubbers",
    "Scotch-Brite Heavy Duty Scrub Pad",
    "Scotch-Brite",
    60,
    72,
    "Pack of 3 Pads",
    75,
    445,
    "scrub_pad",
    "Long-lasting nylon stain-buster kitchen scrubber sponges for pans.",
    [
      "scrub pad",
      "scotch brite",
      "kitchen"
    ]
  ],
  [
    "roastery",
    "Cleaning & Household",
    "Pest Control",
    "Good Knight Gold Flash Refill",
    "Good Knight",
    148,
    168,
    "Twin Pack (2 x 45 ml)",
    56,
    410,
    "mosquito_liquid",
    "Low-smoke rapid action mosquito repellent vaporizer liquid cartridges.",
    [
      "mosquito refill",
      "good knight",
      "household"
    ]
  ],
  [
    "roastery",
    "Home & Kitchen",
    "Bottles & Flasks",
    "Milton Water Bottle",
    "Milton",
    649,
    795,
    "1000 ml",
    24,
    180,
    "milton_bottle",
    "Thermosteel 24-hour hot and cold insulated stainless steel flask.",
    [
      "bottle",
      "milton",
      "kitchen"
    ]
  ],
  [
    "roastery",
    "Home & Kitchen",
    "Storage & Containers",
    "Tupperware Container",
    "Tupperware",
    349,
    420,
    "Set of 2 (500 ml)",
    26,
    155,
    "tupperware",
    "Leakproof BPA-free modular kitchen food storage containers.",
    [
      "tupperware",
      "container",
      "storage"
    ]
  ],
  [
    "roastery",
    "Home & Kitchen",
    "Cookware",
    "Prestige Pressure Cooker",
    "Prestige",
    1599,
    1995,
    "3 Litre",
    14,
    125,
    "pressure_cooker",
    "Heavy-base stainless steel Svachh pressure cooker with safety valve.",
    [
      "cooker",
      "prestige",
      "kitchen"
    ]
  ],
  [
    "roastery",
    "Home & Kitchen",
    "Cookware",
    "Prestige Non-Stick Frying Pan",
    "Prestige",
    699,
    995,
    "240 mm Omega Deluxe",
    18,
    185,
    "frying_pan",
    "PFOA-free granite coated induction-compatible flat cooking skillet.",
    [
      "frying pan",
      "prestige",
      "kitchen"
    ]
  ],
  [
    "roastery",
    "Home & Kitchen",
    "Glassware",
    "Borosil Microwave Glass Bowl Set",
    "Borosil",
    449,
    560,
    "3-Piece Mixing Set",
    22,
    195,
    "glass_bowl",
    "100% borosilicate heat-resistant transparent oven & microwave bowls.",
    [
      "borosil",
      "glass bowl",
      "kitchen"
    ]
  ],
  [
    "roastery",
    "Home & Kitchen",
    "Kitchen Appliances",
    "Prestige Electric Water Kettle",
    "Prestige",
    749,
    1095,
    "1.5 Litre Stainless",
    16,
    210,
    "electric_kettle",
    "Concealed 1500W auto-cutoff stainless steel kettle for tea and water.",
    [
      "kettle",
      "prestige",
      "appliances"
    ]
  ],
  [
    "roastery",
    "Home & Kitchen",
    "Food Wraps",
    "Freshwrapp Heavy Aluminium Foil",
    "Hindalco Freshwrapp",
    199,
    240,
    "25 Meter Roll",
    48,
    355,
    "aluminium_foil",
    "Food-grade tear-safe silver foil keeping tiffin rotis warm & hygienic.",
    [
      "foil",
      "aluminium foil",
      "kitchen"
    ]
  ],
  [
    "roastery",
    "Home & Kitchen",
    "Food Wraps",
    "Oddy Clear Cling Film Wrap",
    "Oddy",
    115,
    145,
    "30 Meter Roll",
    44,
    240,
    "cling_wrap",
    "Stretchable airtight food-grade cling film keeping cut fruits fresh.",
    [
      "cling wrap",
      "plastic wrap",
      "kitchen"
    ]
  ],
  [
    "roastery",
    "Home & Kitchen",
    "Kitchen Linen",
    "Solimo Cotton Kitchen Dish Towels",
    "Solimo",
    179,
    249,
    "Pack of 3 Checkered",
    36,
    225,
    "kitchen_towel",
    "Lint-free super-absorbent woven 100% cotton wiping chef towels.",
    [
      "kitchen towel",
      "napkin",
      "home"
    ]
  ],
  [
    "roastery",
    "Home & Kitchen",
    "Kitchen Tools",
    "Pigeon Stainless Vegetable Peeler",
    "Pigeon",
    89,
    125,
    "Y-Blade Steel Handle",
    52,
    260,
    "vegetable_peeler",
    "Ergonomic surgical-steel razor sharp fruit & vegetable skin peeler.",
    [
      "peeler",
      "pigeon",
      "kitchen tool"
    ]
  ],
  [
    "roastery",
    "Pooja & Religious",
    "Incense Sticks",
    "Mangaldeep Agarbatti",
    "Mangaldeep",
    55,
    65,
    "100 Sticks",
    60,
    290,
    "agarbatti",
    "Soothing sandalwood temple fragrance long-burning agarbatti.",
    [
      "agarbatti",
      "pooja",
      "incense"
    ]
  ],
  [
    "roastery",
    "Pooja & Religious",
    "Camphor & Dhoop",
    "Camphor Tablets",
    "Shubh Pooja",
    85,
    100,
    "100 g",
    48,
    230,
    "camphor",
    "Pure white smokeless aarti camphor tablets.",
    [
      "camphor",
      "kapoor",
      "pooja"
    ]
  ],
  [
    "roastery",
    "Pooja & Religious",
    "Diya & Wicks",
    "Cotton Wicks",
    "Shubh Pooja",
    35,
    45,
    "100 pcs",
    75,
    250,
    "cotton_wicks",
    "Hand-rolled virgin long cotton batti wicks for oil diyas.",
    [
      "wicks",
      "batti",
      "pooja"
    ]
  ],
  [
    "roastery",
    "Pooja & Religious",
    "Pooja Oil & Ghee",
    "Gopuram Cow Pooja Diya Ghee",
    "Gopuram",
    149,
    175,
    "200 ml Jar",
    42,
    250,
    "pooja_ghee",
    "Pure traditional sacred cow ghee crafted exclusively for temple diyas.",
    [
      "pooja ghee",
      "diya oil",
      "pooja"
    ]
  ],
  [
    "roastery",
    "Pooja & Religious",
    "Dhoop & Cones",
    "Cycle Woods Dry Dhoop Sticks",
    "Cycle Pure",
    65,
    75,
    "40 Sticks + Stand",
    55,
    295,
    "dhoop_sticks",
    "Warm natural Mysore sandal and cedarwood smoke dhoop cones.",
    [
      "dhoop",
      "cycle",
      "pooja"
    ]
  ],
  [
    "roastery",
    "Pooja & Religious",
    "Diyas",
    "Handmade Clay Mitti Diyas",
    "Shubh Pooja",
    59,
    80,
    "Pack of 12 Terracotta",
    60,
    275,
    "clay_diya",
    "Traditional hand-fired deep earthen terracotta diyas for evening aarti.",
    [
      "clay diya",
      "mitti diya",
      "pooja"
    ]
  ],
  [
    "roastery",
    "Pooja & Religious",
    "Tilak & Paste",
    "Gopuram Ashtagandha Chandan Paste",
    "Gopuram",
    75,
    95,
    "50 g Jar",
    48,
    220,
    "chandan_paste",
    "Fragrant cooling golden sandalwood sacred tilak paste for worship.",
    [
      "chandan",
      "sandalwood",
      "pooja"
    ]
  ],
  [
    "roastery",
    "Pooja & Religious",
    "Pooja Water",
    "Shubh Pooja Sacred Gulab Jal",
    "Shubh Pooja",
    65,
    80,
    "200 ml Bottle",
    52,
    210,
    "pooja_rose_water",
    "Aromatic pure rose water for abhishekam and festive deity prayers.",
    [
      "rose water",
      "abhishekam",
      "pooja"
    ]
  ],
  [
    "roastery",
    "Pooja & Religious",
    "Pooja Bells",
    "Artisan Brass Temple Pooja Bell",
    "VedicKraft",
    249,
    329,
    "Medium 5-inch Bell",
    24,
    155,
    "brass_bell",
    "Resonant solid polished brass ghanti bell for clear uplifting aarti chimes.",
    [
      "brass bell",
      "ghanti",
      "pooja"
    ]
  ],
  [
    "roastery",
    "Pooja & Religious",
    "Sambrani",
    "Cycle Sambrani Loban Dhoop Cups",
    "Cycle Pure",
    85,
    99,
    "12 Charcoal-Free Cups",
    46,
    265,
    "loban_cups",
    "Instant-lighting benzoin resin sambrani cups purifying home spaces.",
    [
      "loban",
      "sambrani",
      "pooja"
    ]
  ],
  [
    "roastery",
    "Stationery & Office",
    "Notebooks",
    "Classmate Notebook",
    "Classmate",
    65,
    75,
    "180 Pages (Single Line)",
    70,
    320,
    "notebook",
    "Whiter brighter eco-friendly ruled spiral/softcover notebook.",
    [
      "notebook",
      "classmate",
      "stationery"
    ]
  ],
  [
    "roastery",
    "Stationery & Office",
    "Pens",
    "Reynolds Pen",
    "Reynolds",
    50,
    60,
    "Pack of 5",
    80,
    355,
    "pen",
    "Smooth fast-flowing blue ballpoint ink pens for crisp notes.",
    [
      "pen",
      "reynolds",
      "office"
    ]
  ],
  [
    "roastery",
    "Stationery & Office",
    "Pencils",
    "Apsara Pencil",
    "Apsara",
    55,
    65,
    "Pack of 10",
    65,
    275,
    "pencil",
    "Extra-dark HB platinum bonded graphite pencils with eraser.",
    [
      "pencil",
      "apsara",
      "stationery"
    ]
  ],
  [
    "roastery",
    "Stationery & Office",
    "Markers",
    "Camlin White & Permanent Markers",
    "Camlin",
    120,
    140,
    "Pack of 4 Assorted",
    54,
    290,
    "markers",
    "Bold smudge-proof bullet tip vivid pigment ink permanent markers.",
    [
      "markers",
      "camlin",
      "stationery"
    ]
  ],
  [
    "roastery",
    "Stationery & Office",
    "Adhesives",
    "Fevicol MR White Craft Squeeze",
    "Pidilite Fevicol",
    45,
    50,
    "100 g Easy-Flow",
    68,
    380,
    "glue_bottle",
    "Mess-free synthetic resin white craft & school adhesive paste bottle.",
    [
      "glue",
      "fevicol",
      "stationery"
    ]
  ],
  [
    "roastery",
    "Stationery & Office",
    "Tapes",
    "Wonder Transparent Cello Tape",
    "Wonder Tape",
    55,
    65,
    "24 mm x 50 m (Pack of 2)",
    72,
    340,
    "cello_tape",
    "Crystal-clear high-tack BOPP packaging and desk stationery tape rolls.",
    [
      "cello tape",
      "tape",
      "office"
    ]
  ],
  [
    "roastery",
    "Stationery & Office",
    "Notes & Pads",
    "3M Post-it Yellow Sticky Notes",
    "3M Post-it",
    85,
    99,
    "3 x 3 inch (100 Sheets)",
    64,
    330,
    "sticky_notes",
    "Repositionable self-stick canary yellow reminder pads for desks & books.",
    [
      "sticky notes",
      "post-it",
      "stationery"
    ]
  ],
  [
    "roastery",
    "Stationery & Office",
    "Highlighters",
    "Faber-Castell Neon Highlighters",
    "Faber-Castell",
    110,
    125,
    "Pack of 5 Shades",
    48,
    285,
    "highlighters",
    "Chisel-tip vibrant yellow, pink, green & orange study markers.",
    [
      "highlighters",
      "faber castell",
      "study"
    ]
  ],
  [
    "roastery",
    "Stationery & Office",
    "Printing Paper",
    "JK Copier A4 75 GSM Paper Ream",
    "JK Paper",
    325,
    380,
    "500 Sheets Pack",
    32,
    360,
    "a4_paper",
    "Bright ultra-smooth jam-free multi-purpose printer & photocopy sheets.",
    [
      "a4 paper",
      "jk copier",
      "office"
    ]
  ],
  [
    "roastery",
    "Stationery & Office",
    "Math Tools",
    "Classmate Asteroid Geometry Box",
    "Classmate",
    149,
    175,
    "Metal Compass Kit",
    38,
    250,
    "geometry_box",
    "Precision rust-free self-centering compass, divider, protractor & ruler.",
    [
      "geometry box",
      "classmate",
      "school"
    ]
  ],
  [
    "roastery",
    "Electronics & Accessories",
    "Audio",
    "boAt Earphones",
    "boAt",
    499,
    999,
    "BassHeads 100",
    25,
    210,
    "earphones",
    "Hawk-inspired wired earphones with HD mic and punchy bass.",
    [
      "earphones",
      "boat",
      "audio"
    ]
  ],
  [
    "roastery",
    "Electronics & Accessories",
    "Chargers & Cables",
    "Portronics Charger",
    "Portronics",
    599,
    899,
    "20W USB-C Adapter",
    22,
    165,
    "charger",
    "Compact fast PD wall adapter with surge protection.",
    [
      "charger",
      "portronics",
      "usb-c"
    ]
  ],
  [
    "roastery",
    "Electronics & Accessories",
    "Power Banks",
    "Ambrane Power Bank",
    "Ambrane",
    1099,
    1599,
    "10000 mAh",
    18,
    195,
    "power_bank",
    "Dual-output 22.5W rapid charge lithium-polymer power bank.",
    [
      "power bank",
      "ambrane",
      "electronics"
    ]
  ],
  [
    "roastery",
    "Electronics & Accessories",
    "Batteries",
    "Duracell Ultra AA Alkaline",
    "Duracell",
    165,
    190,
    "Pack of 4 Batteries",
    62,
    410,
    "aa_batteries",
    "100% leak-proof Duralock long-lasting AA batteries for remotes & toys.",
    [
      "batteries",
      "duracell",
      "electronics"
    ]
  ],
  [
    "roastery",
    "Electronics & Accessories",
    "Storage",
    "SanDisk Cruzer Blade 64GB USB",
    "SanDisk",
    429,
    599,
    "64 GB Flash Drive",
    30,
    275,
    "usb_pendrive",
    "Ultra-compact pocketable USB 2.0/3.0 flash drive for docs & media.",
    [
      "pendrive",
      "sandisk",
      "usb"
    ]
  ],
  [
    "roastery",
    "Electronics & Accessories",
    "Chargers & Cables",
    "Ambrane Unbreakable USB-C Cable",
    "Ambrane",
    179,
    299,
    "1.5 m Braided 3A Fast",
    45,
    330,
    "usbc_cable",
    "Tough nylon-braided 480Mbps sync & fast charging Type-C data cord.",
    [
      "usb-c cable",
      "charger",
      "ambrane"
    ]
  ],
  [
    "roastery",
    "Electronics & Accessories",
    "PC Peripherals",
    "Logitech M171 Wireless Mouse",
    "Logitech",
    599,
    795,
    "2.4 GHz USB Receiver",
    24,
    290,
    "wireless_mouse",
    "Ambidextrous smooth optical wireless mouse with 12-month battery life.",
    [
      "wireless mouse",
      "logitech",
      "computer"
    ]
  ],
  [
    "roastery",
    "Electronics & Accessories",
    "PC Peripherals",
    "Dell MS116 Wired Optical Mouse",
    "Dell",
    299,
    449,
    "1000 DPI USB Wired",
    28,
    240,
    "wired_mouse",
    "Plug-and-play comfortable reliable wired desktop optical mouse.",
    [
      "wired mouse",
      "dell",
      "electronics"
    ]
  ],
  [
    "roastery",
    "Electronics & Accessories",
    "Audio",
    "boAt Rockerz 255 Pro+ Neckband",
    "boAt",
    1099,
    1799,
    "40H Playtime BT 5.2",
    20,
    310,
    "neckband_earbuds",
    "ASAP rapid charge IPX7 water-resistant magnetic Bluetooth neckband.",
    [
      "neckband",
      "boat",
      "earbuds"
    ]
  ],
  [
    "roastery",
    "Electronics & Accessories",
    "Desk Lighting",
    "Wipro Rechargeable LED Study Lamp",
    "Wipro",
    649,
    899,
    "3-Grade Touch Dimming",
    22,
    190,
    "desk_lamp",
    "Flexible gooseneck eye-care diffused LED rechargeable reading lamp.",
    [
      "desk lamp",
      "wipro",
      "study lamp"
    ]
  ],
  [
    "wellness",
    "Health & Wellness",
    "Health Devices",
    "Digital Thermometer",
    "Dr. Trust Care",
    249,
    349,
    "1 Unit",
    28,
    190,
    "thermometer",
    "Fast waterproof clinical fever thermometer with fever alarm.",
    [
      "thermometer",
      "health",
      "wellness"
    ]
  ],
  [
    "wellness",
    "Health & Wellness",
    "Hydration & ORS",
    "ORS Sachets",
    "Electral WHO",
    110,
    125,
    "Pack of 5",
    65,
    340,
    "ors",
    "WHO oral rehydration electrolyte powder for instant recovery.",
    [
      "ors",
      "hydration",
      "health"
    ]
  ],
  [
    "wellness",
    "Health & Wellness",
    "First Aid",
    "First Aid Kit",
    "CareFirst Emergency",
    349,
    449,
    "24-Piece Pouch",
    26,
    150,
    "first_aid",
    "Essential bandages, antiseptic swabs, gauze and medical tape kit.",
    [
      "first aid",
      "health",
      "care"
    ]
  ],
  [
    "wellness",
    "Health & Wellness",
    "First Aid",
    "Savlon Antiseptic Disinfectant",
    "Savlon",
    115,
    130,
    "200 ml Liquid",
    56,
    370,
    "antiseptic_liquid",
    "Sting-free chlorhexidine first-aid wound wash and home sanitizer.",
    [
      "antiseptic",
      "savlon",
      "first aid"
    ]
  ],
  [
    "wellness",
    "Health & Wellness",
    "First Aid",
    "Band-Aid Washproof First Aid Strips",
    "Johnson & Johnson",
    48,
    55,
    "Pack of 20 Strips",
    74,
    420,
    "band_aid",
    "Breathable cushioned waterproof medicated adhesive bandage strips.",
    [
      "band aid",
      "plasters",
      "first aid"
    ]
  ],
  [
    "wellness",
    "Health & Wellness",
    "Cold & Cough",
    "Vicks VapoRub Cold Relief Balm",
    "Vicks",
    149,
    165,
    "50 ml Bottle",
    52,
    460,
    "vaporub",
    "Camphor, menthol & eucalyptus rub providing 8-hour cold & congestion relief.",
    [
      "vicks",
      "vaporub",
      "cold care"
    ]
  ],
  [
    "wellness",
    "Health & Wellness",
    "Digestive Care",
    "Digene Mint Antacid Chewable Tabs",
    "Digene",
    28,
    32,
    "15 Tablets Strip",
    80,
    495,
    "antacid_tablets",
    "Fast cooling relief from acidity, heartburn, indigestion & gas.",
    [
      "digene",
      "antacid",
      "health"
    ]
  ],
  [
    "wellness",
    "Health & Wellness",
    "Pain Relief",
    "Volini Instant Muscle Pain Spray",
    "Volini",
    195,
    220,
    "60 g Aerosol Can",
    46,
    385,
    "pain_spray",
    "Deep-penetrating diclofenac sprain & joint pain relief mist spray.",
    [
      "volini",
      "pain spray",
      "wellness"
    ]
  ],
  [
    "wellness",
    "Health & Wellness",
    "Health Devices",
    "Dr. Morepen Fingertip Pulse Oximeter",
    "Dr. Morepen",
    899,
    1499,
    "OLED SpO2 + PR Monitor",
    18,
    210,
    "oximeter",
    "Accurate portable blood oxygen saturation & pulse rate monitor.",
    [
      "oximeter",
      "spo2",
      "health devices"
    ]
  ],
  [
    "wellness",
    "Health & Wellness",
    "Protective Gear",
    "3-Ply Meltblown Surgical Face Masks",
    "CareShield",
    149,
    250,
    "Box of 50 Blue",
    40,
    310,
    "face_mask",
    "High-filtration breathable ear-loop disposable 3-layer face masks.",
    [
      "face mask",
      "masks",
      "wellness"
    ]
  ],
  [
    "roastery",
    "Pet Supplies",
    "Dog Food",
    "Drools Dog Food",
    "Drools",
    295,
    345,
    "1.2 kg",
    28,
    190,
    "dog_food",
    "Complete nutrition chicken & egg adult dry kibble.",
    [
      "dog food",
      "drools",
      "pets"
    ]
  ],
  [
    "roastery",
    "Pet Supplies",
    "Cat Food",
    "Whiskas Cat Food",
    "Whiskas",
    245,
    275,
    "480 g",
    30,
    175,
    "cat_food",
    "Ocean fish crunchy pockets balanced nutrition for adult cats.",
    [
      "cat food",
      "whiskas",
      "pets"
    ]
  ],
  [
    "roastery",
    "Pet Supplies",
    "Pet Hygiene",
    "Cat Litter",
    "PurrClean",
    349,
    420,
    "5 kg",
    20,
    130,
    "cat_litter",
    "Fast-clumping low-dust lavender scented bentonite cat litter.",
    [
      "cat litter",
      "pets",
      "hygiene"
    ]
  ],
  [
    "roastery",
    "Pet Supplies",
    "Dog Food",
    "Pedigree Adult Chicken & Veg",
    "Pedigree",
    265,
    290,
    "1.2 kg Pack",
    42,
    340,
    "pedigree_dog",
    "Balanced complete crunch kibble keeping dog coat shiny & active.",
    [
      "pedigree",
      "dog food",
      "pets"
    ]
  ],
  [
    "roastery",
    "Pet Supplies",
    "Puppy Food",
    "Pedigree Puppy Milk & Chicken",
    "Pedigree",
    295,
    325,
    "1.2 kg Pack",
    34,
    275,
    "puppy_kibble",
    "Calcium & DHA fortified starter dry nutrition kibble for growing puppies.",
    [
      "puppy food",
      "pedigree",
      "dogs"
    ]
  ],
  [
    "roastery",
    "Pet Supplies",
    "Dog Treats",
    "Pedigree Dentastix Medium Treats",
    "Pedigree",
    165,
    190,
    "7 Sticks (180 g)",
    46,
    260,
    "dog_bones",
    "X-shaped tasty daily oral care chews reducing tartar buildup.",
    [
      "dentastix",
      "dog treats",
      "pets"
    ]
  ],
  [
    "roastery",
    "Pet Supplies",
    "Cat Food",
    "Whiskas Tuna Wet Jelly Meal",
    "Whiskas",
    48,
    50,
    "85 g Single Pouch",
    90,
    480,
    "cat_wet_food",
    "Real succulent steamed tuna pieces in hydrating gravy pouch for cats.",
    [
      "whiskas",
      "cat food",
      "wet food"
    ]
  ],
  [
    "roastery",
    "Pet Supplies",
    "Pet Grooming",
    "Heads Up For Tails Deshedding Brush",
    "HUFT Care",
    249,
    325,
    "Self-Cleaning Slicker",
    24,
    175,
    "pet_brush",
    "Gentle rounded steel bristles lifting loose undercoat and detangling fur.",
    [
      "pet brush",
      "grooming",
      "dogs"
    ]
  ],
  [
    "roastery",
    "Pet Supplies",
    "Pet Bowls",
    "Anti-Skid Stainless Pet Feeding Bowl",
    "PetPals",
    199,
    275,
    "500 ml Rubber Base",
    32,
    210,
    "pet_bowl",
    "Dishwasher-safe rust-free non-tip stainless steel water & kibble bowl.",
    [
      "pet bowl",
      "dog bowl",
      "pets"
    ]
  ],
  [
    "roastery",
    "Pet Supplies",
    "Walk Gear",
    "Heavy Reflective Nylon Dog Leash",
    "PetPals",
    249,
    349,
    "1.5 m Padded Grip",
    26,
    185,
    "dog_leash",
    "Night-reflective braided nylon harness lead with smooth swivel hook.",
    [
      "dog leash",
      "collar",
      "pets"
    ]
  ],
  [
    "fresh",
    "Meat, Fish & Seafood",
    "Fresh Poultry",
    "Fresh Chicken Curry Cut",
    "WayneMart Meats",
    249,
    285,
    "500 g",
    26,
    280,
    "chicken",
    "Antibiotic-residue-free chilled skinless curry cut chicken.",
    [
      "chicken",
      "meat",
      "fresh"
    ]
  ],
  [
    "fresh",
    "Meat, Fish & Seafood",
    "Freshwater Fish",
    "Fresh Rohu Fish",
    "WayneMart Catch",
    235,
    270,
    "500 g",
    20,
    165,
    "fish",
    "Cleaned Bengali-cut freshwater rohu steaks packed chilled.",
    [
      "fish",
      "rohu",
      "seafood"
    ]
  ],
  [
    "fresh",
    "Meat, Fish & Seafood",
    "Seafood & Prawns",
    "Fresh Prawns",
    "WayneMart Catch",
    385,
    445,
    "250 g (Peeled)",
    18,
    195,
    "prawns",
    "Deveined peeled medium coastal tiger prawns packed on ice.",
    [
      "prawns",
      "seafood",
      "fish"
    ]
  ],
  [
    "fresh",
    "Meat, Fish & Seafood",
    "Fresh Poultry",
    "Boneless Chicken Breast Fillet",
    "WayneMart Meats",
    289,
    330,
    "450 g Chilled",
    28,
    360,
    "chicken_breast",
    "High-protein skinless trimmed breast fillets ready for grilling & pan sear.",
    [
      "chicken breast",
      "boneless",
      "meat"
    ]
  ],
  [
    "fresh",
    "Meat, Fish & Seafood",
    "Fresh Poultry",
    "Fresh Chicken Tangdi Drumsticks",
    "WayneMart Meats",
    259,
    295,
    "500 g (4–5 pcs)",
    26,
    315,
    "chicken_drumsticks",
    "Juicy tender skinned chicken leg drumsticks perfect for tandoori & roast.",
    [
      "drumsticks",
      "chicken leg",
      "meat"
    ]
  ],
  [
    "fresh",
    "Meat, Fish & Seafood",
    "Fresh Mutton",
    "Tender Goat Curry Cut Mutton",
    "WayneMart Meats",
    495,
    560,
    "500 g Mix Cuts",
    18,
    295,
    "mutton_cut",
    "Farm-raised juicy shoulder & rib goat curry cuts cleanly trimmed.",
    [
      "mutton",
      "goat meat",
      "meat"
    ]
  ],
  [
    "fresh",
    "Meat, Fish & Seafood",
    "Marine Fish",
    "Whole Cleaned Silver Pomfret",
    "WayneMart Catch",
    449,
    515,
    "450–500 g Pack",
    16,
    230,
    "pomfret_fish",
    "Delicate sweet coastal whole silver pomfret gutted & ready for pan fry.",
    [
      "pomfret",
      "fish",
      "seafood"
    ]
  ],
  [
    "fresh",
    "Meat, Fish & Seafood",
    "Fish Fillets",
    "Skinless Basa / Bhetki Fish Fillets",
    "WayneMart Catch",
    315,
    365,
    "400 g Pack",
    22,
    250,
    "fish_fillet",
    "Boneless juicy mild-flavoured white fish fillets packed temperature-controlled.",
    [
      "fish fillet",
      "basa",
      "seafood"
    ]
  ],
  [
    "fresh",
    "Meat, Fish & Seafood",
    "Marine Fish",
    "Fresh Seer / Surmai King Fish Steaks",
    "WayneMart Catch",
    525,
    599,
    "500 g Slices",
    15,
    215,
    "king_fish",
    "Center-bone meaty surmai steaks cut fresh for coastal tawa masala fry.",
    [
      "surmai",
      "king fish",
      "seafood"
    ]
  ],
  [
    "fresh",
    "Meat, Fish & Seafood",
    "Minced Meats",
    "Fresh Finely Ground Chicken Keema",
    "WayneMart Meats",
    279,
    315,
    "450 g Pack",
    24,
    285,
    "chicken_keema",
    "Freshly minced boneless chicken thigh & breast keema for kebabs & patties.",
    [
      "chicken keema",
      "mince",
      "meat"
    ]
  ],
  [
    "fresh",
    "Frozen Foods",
    "Frozen Snacks",
    "McCain French Fries",
    "McCain",
    129,
    145,
    "420 g",
    38,
    345,
    "french_fries",
    "Golden crunchy classic salted frozen potato french fries.",
    [
      "fries",
      "mccain",
      "frozen"
    ]
  ],
  [
    "fresh",
    "Frozen Foods",
    "Frozen Vegetables",
    "Frozen Green Peas",
    "Safal Frozen",
    99,
    115,
    "500 g",
    42,
    310,
    "green_peas",
    "Sweet tender flash-frozen green peas ready in minutes.",
    [
      "peas",
      "frozen",
      "vegetables"
    ]
  ],
  [
    "fresh",
    "Frozen Foods",
    "Frozen Snacks",
    "Frozen Veg Momos",
    "Prasuma / Chef Fresh",
    175,
    205,
    "10 pcs (240 g)",
    32,
    275,
    "veg_momos",
    "Juicy Himalayan veggie momos with spicy red chilli dip.",
    [
      "momos",
      "frozen",
      "snacks"
    ]
  ],
  [
    "fresh",
    "Frozen Foods",
    "Frozen Snacks",
    "McCain Potato Smiles Happy Shapes",
    "McCain",
    135,
    155,
    "415 g",
    40,
    390,
    "potato_smiles",
    "Fun golden crispy mashed-potato smiley snacks kids adore in minutes.",
    [
      "smiles",
      "mccain",
      "frozen"
    ]
  ],
  [
    "fresh",
    "Frozen Foods",
    "Frozen Vegetables",
    "Safal Frozen Golden Sweet Corn",
    "Safal",
    95,
    110,
    "500 g Pack",
    48,
    345,
    "sweet_corn",
    "Tender naturally sweet flash-frozen American corn kernels for soups & salads.",
    [
      "sweet corn",
      "frozen corn",
      "frozen"
    ]
  ],
  [
    "fresh",
    "Frozen Foods",
    "Frozen Snacks",
    "McCain Crispy Veggie Burger Patty",
    "McCain",
    149,
    170,
    "360 g (6 Patties)",
    34,
    295,
    "veg_patty",
    "Herbed garden vegetable potato patties ready straight from freezer to pan.",
    [
      "veg patty",
      "burger patty",
      "frozen"
    ]
  ],
  [
    "fresh",
    "Frozen Foods",
    "Frozen Non-Veg",
    "CP Crispy Chicken Nuggets",
    "CP Five Star",
    249,
    285,
    "400 g Pack",
    28,
    320,
    "chicken_nuggets",
    "Crunchy breaded tender minced chicken nuggets air-fry or fry in 3 mins.",
    [
      "chicken nuggets",
      "nuggets",
      "frozen"
    ]
  ],
  [
    "fresh",
    "Frozen Foods",
    "Frozen Flatbreads",
    "iD Malabar Flaky Parotta",
    "iD Fresh",
    99,
    110,
    "400 g (5 Parottas)",
    50,
    440,
    "frozen_paratha",
    "Layered soft authentic Kerala style multi-folded ready-to-cook parottas.",
    [
      "paratha",
      "parotta",
      "id fresh"
    ]
  ],
  [
    "fresh",
    "Frozen Foods",
    "Frozen Snacks",
    "McCain Cheese Jalapeno Nuggets",
    "McCain",
    159,
    185,
    "250 g Pack",
    36,
    310,
    "cheese_nuggets",
    "Ooey-gooey melted cheddar cheese shots with mild jalapeno crunch.",
    [
      "cheese nuggets",
      "mccain",
      "frozen"
    ]
  ],
  [
    "fresh",
    "Frozen Foods",
    "Ice Creams",
    "Amul Real Milk Vanilla Magic Tub",
    "Amul",
    195,
    220,
    "1 Litre Family Tub",
    32,
    415,
    "vanilla_icecream",
    "Rich pure-milk creamy classic Madagascar vanilla family ice cream tub.",
    [
      "ice cream",
      "amul vanilla",
      "frozen"
    ]
  ],
  [
    "roastery",
    "Clothing & Fashion",
    "Men's Basics",
    "Men's Cotton T-Shirt",
    "UrbanWeave",
    399,
    599,
    "Size M / L",
    24,
    145,
    "tshirt",
    "100% combed ringspun cotton breathable crew neck tee.",
    [
      "tshirt",
      "clothing",
      "fashion"
    ]
  ],
  [
    "roastery",
    "Clothing & Fashion",
    "Women's Activewear",
    "Women's Leggings",
    "UrbanWeave",
    449,
    699,
    "Free Size / M",
    22,
    130,
    "leggings",
    "Four-way stretch super-soft ankle-length cotton lycra leggings.",
    [
      "leggings",
      "fashion",
      "apparel"
    ]
  ],
  [
    "roastery",
    "Clothing & Fashion",
    "Everyday Socks",
    "Ankle Socks",
    "Jockey Comfort",
    149,
    189,
    "Pack of 3 Pairs",
    40,
    210,
    "socks",
    "Cushioned combed-cotton breathable ankle socks.",
    [
      "socks",
      "clothing",
      "fashion"
    ]
  ],
  [
    "roastery",
    "Clothing & Fashion",
    "Men's Bottomwear",
    "Jockey Cotton Lounge Track Pants",
    "Jockey",
    699,
    899,
    "Size M / L Charcoal",
    20,
    175,
    "track_pants",
    "Super-combed cotton rich stretch joggers with deep side zip pockets.",
    [
      "track pants",
      "jockey",
      "clothing"
    ]
  ],
  [
    "roastery",
    "Clothing & Fashion",
    "Women's Ethnic",
    "Aurelia Breathable Cotton Kurti",
    "Aurelia",
    599,
    899,
    "Size M / L Block Print",
    18,
    165,
    "cotton_kurti",
    "Lightweight A-line hand-block summer printed everyday straight cotton kurta.",
    [
      "kurti",
      "cotton",
      "fashion"
    ]
  ],
  [
    "roastery",
    "Clothing & Fashion",
    "Everyday Socks",
    "Van Heusen Formal Dress Socks",
    "Van Heusen",
    199,
    249,
    "Pack of 3 Black/Navy",
    36,
    230,
    "formal_socks",
    "Anti-bacterial bamboo-cotton odour-resistant soft work calf-length socks.",
    [
      "socks",
      "formal",
      "fashion"
    ]
  ],
  [
    "roastery",
    "Clothing & Fashion",
    "Accessories",
    "Park Avenue Pure Cotton Handkerchiefs",
    "Park Avenue",
    179,
    225,
    "Box of 4 Assorted",
    42,
    240,
    "handkerchief",
    "Soft hemmed 100% crisp combed cotton men & unisex pocket kerchiefs.",
    [
      "handkerchief",
      "cotton",
      "fashion"
    ]
  ],
  [
    "roastery",
    "Clothing & Fashion",
    "Headwear",
    "Puma Unisex Sports Baseball Cap",
    "Puma",
    449,
    599,
    "Free Size Adjustable",
    24,
    195,
    "sports_cap",
    "Lightweight moisture-wicking curved brim outdoor athletic cap.",
    [
      "cap",
      "puma",
      "sports"
    ]
  ],
  [
    "roastery",
    "Clothing & Fashion",
    "Winterwear",
    "UrbanWeave Fleece Pullover Hoodie",
    "UrbanWeave",
    799,
    1199,
    "Size L Black/Grey",
    16,
    155,
    "hoodie",
    "320 GSM brushed cotton warm fleece kangaroo-pocket casual hoodie.",
    [
      "hoodie",
      "sweatshirt",
      "clothing"
    ]
  ],
  [
    "roastery",
    "Clothing & Fashion",
    "Denim",
    "Levi's Slim Tapered Denim Jeans",
    "Levi's",
    1499,
    2199,
    "Waist 32 Dark Indigo",
    14,
    180,
    "denim_jeans",
    "Stretch comfortable classic 5-pocket indigo everyday denim jeans.",
    [
      "jeans",
      "denim",
      "fashion"
    ]
  ],
  [
    "roastery",
    "Home Improvement & Hardware",
    "Lighting",
    "Philips LED Bulb",
    "Philips",
    135,
    165,
    "9W Cool Day White",
    46,
    260,
    "led_bulb",
    "Energy-saving glare-free B22 9-watt LED home bulb.",
    [
      "bulb",
      "philips",
      "hardware"
    ]
  ],
  [
    "roastery",
    "Home Improvement & Hardware",
    "Hand Tools",
    "Screwdriver Set",
    "Stanley / Taparia",
    349,
    449,
    "8-in-1 Precision Kit",
    20,
    140,
    "screwdriver",
    "Hardened chrome-vanadium magnetic screwdriver multi-bit tool kit.",
    [
      "screwdriver",
      "tools",
      "hardware"
    ]
  ],
  [
    "roastery",
    "Home Improvement & Hardware",
    "Electricals",
    "Extension Board",
    "Anchor / Havells",
    449,
    549,
    "4-Socket 2m Cord",
    25,
    185,
    "extension_board",
    "Surge-protected 4-socket universal power strip with master switch.",
    [
      "extension board",
      "electrical",
      "hardware"
    ]
  ],
  [
    "roastery",
    "Home Improvement & Hardware",
    "Smart Lighting",
    "Wipro Wi-Fi 16M Color Smart Bulb",
    "Wipro",
    549,
    799,
    "9W B22 App Controlled",
    24,
    240,
    "smart_bulb",
    "Alexa & Google Assistant voice-controlled dimmable RGBW LED bulb.",
    [
      "smart bulb",
      "wipro",
      "lighting"
    ]
  ],
  [
    "roastery",
    "Home Improvement & Hardware",
    "Electricals",
    "Steelgrip PVC Electrical Tape Roll",
    "Steelgrip",
    45,
    55,
    "Pack of 3 Rolls",
    80,
    390,
    "electrical_tape",
    "Flame-retardant high-dielectric black insulation tape for home wiring.",
    [
      "electrical tape",
      "steelgrip",
      "hardware"
    ]
  ],
  [
    "roastery",
    "Home Improvement & Hardware",
    "Security Locks",
    "Godrej Nav-Tal Heavy Brass Padlock",
    "Godrej",
    349,
    420,
    "6-Lever + 3 Keys",
    26,
    225,
    "padlock",
    "Rust-proof hardened steel shackle solid brass locking safety padlock.",
    [
      "padlock",
      "godrej",
      "security"
    ]
  ],
  [
    "roastery",
    "Home Improvement & Hardware",
    "Hand Tools",
    "Taparia Tubular Steel Claw Hammer",
    "Taparia",
    299,
    385,
    "450 g Cushion Grip",
    22,
    165,
    "claw_hammer",
    "Drop-forged steel nail puller & carpenter DIY fixing claw hammer.",
    [
      "hammer",
      "taparia",
      "tools"
    ]
  ],
  [
    "roastery",
    "Home Improvement & Hardware",
    "Wall Organizers",
    "3M Command Self-Adhesive Wall Hooks",
    "3M Command",
    149,
    179,
    "Pack of 6 Utility Hooks",
    48,
    295,
    "wall_hooks",
    "Damage-free strong hold sticky wall key & towel hangers leaving no marks.",
    [
      "wall hooks",
      "3m",
      "hardware"
    ]
  ],
  [
    "roastery",
    "Home Improvement & Hardware",
    "Door Hardware",
    "Stainless Steel Magnetic Door Stopper",
    "HardwarePro",
    199,
    275,
    "Heavy Cushion Floor Mount",
    30,
    170,
    "door_stopper",
    "Brush-finish stainless rust-resistant wall/floor noise-free door catch.",
    [
      "door stopper",
      "hardware",
      "home"
    ]
  ],
  [
    "roastery",
    "Home Improvement & Hardware",
    "Electrical Testers",
    "Taparia Neon Line Voltage Tester",
    "Taparia",
    65,
    85,
    "500V Flat Screw Tip",
    56,
    260,
    "voltage_tester",
    "Bright insulated neon circuit phase line tester screwdriver.",
    [
      "tester",
      "voltage",
      "tools"
    ]
  ],
  [
    "roastery",
    "Sports & Fitness",
    "Yoga & Mats",
    "Yoga Mat",
    "Boldfit",
    499,
    799,
    "6 mm Anti-Skid",
    22,
    175,
    "yoga_mat",
    "High-density NBR cushioned anti-slip home workout yoga mat.",
    [
      "yoga mat",
      "fitness",
      "sports"
    ]
  ],
  [
    "roastery",
    "Sports & Fitness",
    "Workout Gear",
    "Resistance Band",
    "Boldfit",
    249,
    349,
    "Medium 15 kg Loop",
    30,
    160,
    "resistance_band",
    "Durable natural latex strength-training toning resistance band.",
    [
      "resistance band",
      "fitness",
      "workout"
    ]
  ],
  [
    "roastery",
    "Sports & Fitness",
    "Cardio",
    "Skipping Rope",
    "Nivia / Strauss",
    179,
    249,
    "Adjustable 2.8 m",
    34,
    155,
    "skipping_rope",
    "Tangle-free ball-bearing speed jump rope with foam grips.",
    [
      "skipping rope",
      "cardio",
      "sports"
    ]
  ],
  [
    "roastery",
    "Sports & Fitness",
    "Strength Gear",
    "Boldfit Neoprene PVC Dumbbells Pair",
    "Boldfit",
    499,
    799,
    "2 x 2 kg Set",
    20,
    225,
    "dumbbells",
    "Anti-roll hexagonal soft-grip home fitness aerobic dumbbell pair.",
    [
      "dumbbells",
      "fitness",
      "workout"
    ]
  ],
  [
    "roastery",
    "Sports & Fitness",
    "Strength Gear",
    "Strauss Adjustable Hand Gripper",
    "Strauss",
    229,
    349,
    "10–40 kg Resistance",
    32,
    210,
    "hand_gripper",
    "Heavy stainless tension spring forearm & grip strength trainer.",
    [
      "hand gripper",
      "fitness",
      "sports"
    ]
  ],
  [
    "roastery",
    "Sports & Fitness",
    "Accessories",
    "Boldfit Typhoon Protein Gym Shaker",
    "Boldfit",
    249,
    399,
    "700 ml Leakproof + Ball",
    38,
    275,
    "gym_shaker",
    "BPA-free spill-proof matte black protein supplement mixing shaker.",
    [
      "shaker",
      "gym bottle",
      "fitness"
    ]
  ],
  [
    "roastery",
    "Sports & Fitness",
    "Badminton",
    "Yonex Mavis 350 Nylon Shuttlecocks",
    "Yonex",
    799,
    995,
    "Tube of 6 Yellow",
    26,
    260,
    "shuttlecock",
    "Tournament-grade stable flight green-cap nylon badminton shuttles.",
    [
      "shuttlecock",
      "yonex",
      "badminton"
    ]
  ],
  [
    "roastery",
    "Sports & Fitness",
    "Cricket",
    "Cosco Light Heavy Tennis Cricket Ball",
    "Cosco",
    99,
    120,
    "Single Yellow Ball",
    64,
    340,
    "cricket_ball",
    "High-bounce durable rubberized felt gully & turf cricket tennis ball.",
    [
      "cricket ball",
      "cosco",
      "sports"
    ]
  ],
  [
    "roastery",
    "Sports & Fitness",
    "Football",
    "Nivia Shining Star Size 5 Football",
    "Nivia",
    649,
    899,
    "Hand Stitched PU",
    18,
    205,
    "football",
    "All-weather waterproof size-5 rubberized bladder match training football.",
    [
      "football",
      "nivia",
      "sports"
    ]
  ],
  [
    "roastery",
    "Sports & Fitness",
    "Recovery & Support",
    "Nivia Compression Knee Sleeve Support",
    "Nivia",
    279,
    399,
    "Single Pack Large",
    30,
    185,
    "knee_sleeve",
    "Breathable four-way elastic athletic patella joint compression brace.",
    [
      "knee sleeve",
      "support",
      "sports"
    ]
  ],
  [
    "roastery",
    "Toys & Games",
    "Creative Toys",
    "Building Blocks",
    "Funskool",
    399,
    499,
    "80 Pcs Set",
    20,
    145,
    "blocks",
    "Colorful interlocking stem creative building bricks for kids 3+.",
    [
      "blocks",
      "toys",
      "kids"
    ]
  ],
  [
    "roastery",
    "Toys & Games",
    "RC Toys",
    "Remote Control Car",
    "Skillmatics / SpeedX",
    699,
    999,
    "1:24 Scale Racing",
    15,
    130,
    "rc_car",
    "High-speed rechargeable 4-channel radio-controlled stunt car.",
    [
      "rc car",
      "toys",
      "games"
    ]
  ],
  [
    "roastery",
    "Toys & Games",
    "Soft Toys",
    "Teddy Bear",
    "CuddleClub",
    349,
    499,
    "30 cm Plush",
    24,
    165,
    "teddy_bear",
    "Ultra-soft washable huggable plush brown teddy bear.",
    [
      "teddy bear",
      "toys",
      "gift"
    ]
  ],
  [
    "roastery",
    "Toys & Games",
    "Puzzles",
    "Funskool 3x3 Stickerless Speed Cube",
    "Funskool",
    249,
    349,
    "Smooth Corner-Cut 3x3",
    32,
    260,
    "rubiks_cube",
    "Fast effortless turning classic brain-teaser puzzle speedcube.",
    [
      "rubiks cube",
      "puzzle",
      "toys"
    ]
  ],
  [
    "roastery",
    "Toys & Games",
    "Card Games",
    "Mattel Official UNO Card Game",
    "Mattel",
    149,
    199,
    "108 Classic Cards",
    52,
    410,
    "uno_cards",
    "Iconic family & party colour-matching draw-4 game deck.",
    [
      "uno",
      "cards",
      "games"
    ]
  ],
  [
    "roastery",
    "Toys & Games",
    "Board Games",
    "Hasbro Monopoly Classic Deal Board",
    "Hasbro",
    499,
    699,
    "Family Trading Edition",
    20,
    235,
    "monopoly_game",
    "Property trading dice tokens & paper money strategy family board game.",
    [
      "monopoly",
      "board game",
      "toys"
    ]
  ],
  [
    "roastery",
    "Toys & Games",
    "Board Games",
    "Funskool Ludo & Snakes Magnetic Board",
    "Funskool",
    299,
    399,
    "Foldable Travel Set",
    28,
    245,
    "ludo_board",
    "Anti-slip magnetic pawns classic Indian family game board.",
    [
      "ludo",
      "board game",
      "games"
    ]
  ],
  [
    "roastery",
    "Toys & Games",
    "Die-Cast Vehicles",
    "Hot Wheels Die-Cast Metal Racer",
    "Hot Wheels",
    179,
    199,
    "1:64 Scale Collector Car",
    46,
    365,
    "diecast_car",
    "Authentic glossy die-cast metal street & track mini toy car.",
    [
      "hot wheels",
      "toy car",
      "toys"
    ]
  ],
  [
    "roastery",
    "Toys & Games",
    "Art & Craft",
    "Crayola / Camlin 24 Wax Crayons Box",
    "Camlin",
    110,
    130,
    "24 Non-Toxic Shades",
    48,
    285,
    "crayons_set",
    "Vibrant break-resistant smooth colouring crayons in reusable carry tub.",
    [
      "crayons",
      "art",
      "kids"
    ]
  ],
  [
    "roastery",
    "Toys & Games",
    "Outdoor Toys",
    "Spalding / Cosco Kids Mini Basketball",
    "Cosco Kids",
    349,
    449,
    "Size 3 Grip Rubber",
    24,
    175,
    "basketball_toy",
    "All-surface pebble grip bouncy orange starter basketball for kids.",
    [
      "basketball",
      "toys",
      "kids"
    ]
  ],
  [
    "roastery",
    "Automobile Essentials",
    "Car Care",
    "Car Air Freshener",
    "Godrej Aer",
    269,
    325,
    "45 g Twist Gel",
    38,
    220,
    "car_freshener",
    "Long-lasting spill-proof car dashboard musk fragrance gel.",
    [
      "air freshener",
      "car",
      "auto"
    ]
  ],
  [
    "roastery",
    "Automobile Essentials",
    "Cleaning Cloths",
    "Microfiber Cleaning Cloth",
    "3M / Wavex",
    179,
    249,
    "Pack of 3 (400 GSM)",
    45,
    245,
    "microfiber",
    "Lint-free swirl-free ultra-absorbent auto detailing cloths.",
    [
      "microfiber",
      "cloth",
      "car"
    ]
  ],
  [
    "roastery",
    "Automobile Essentials",
    "Two-Wheeler Gear",
    "Bike Mobile Holder",
    "Bobotrak Pro",
    399,
    599,
    "Handlebar Claw Mount",
    22,
    180,
    "bike_holder",
    "Shockproof 360-degree handlebar smartphone mount for riders.",
    [
      "mobile holder",
      "bike",
      "automobile"
    ]
  ],
  [
    "roastery",
    "Automobile Essentials",
    "Car Accessories",
    "Portronics Clamps Dashboard Phone Mount",
    "Portronics",
    349,
    599,
    "360° Suction Grip",
    28,
    240,
    "car_phone_stand",
    "Strong gel suction lock extendable dashboard & windshield phone cradle.",
    [
      "car phone mount",
      "portronics",
      "auto"
    ]
  ],
  [
    "roastery",
    "Automobile Essentials",
    "Car Electronics",
    "Boat Dual Port 18W Rapid Car Charger",
    "boAt",
    399,
    699,
    "Dual USB Metal Body",
    30,
    260,
    "car_charger",
    "Quick-charge universal 12V/24V car cigarette socket mobile adapter.",
    [
      "car charger",
      "boat",
      "auto"
    ]
  ],
  [
    "roastery",
    "Automobile Essentials",
    "Emergency Tools",
    "Tusa Portable Digital Tyre Inflator",
    "Tusa Care",
    1499,
    2199,
    "12V DC Auto Cut-Off",
    12,
    165,
    "tyre_inflator",
    "Compact car & bike emergency digital PSI compressor air pump with LED.",
    [
      "tyre inflator",
      "air pump",
      "car"
    ]
  ],
  [
    "roastery",
    "Automobile Essentials",
    "Car Wash",
    "Wavex pH-Neutral Wash & Wax Shampoo",
    "Wavex",
    249,
    349,
    "1 Litre High Foam",
    28,
    215,
    "car_shampoo",
    "Thick carnauba foam shampoo safely lifting mud while protecting paint gloss.",
    [
      "car shampoo",
      "car wash",
      "auto"
    ]
  ],
  [
    "roastery",
    "Automobile Essentials",
    "Two-Wheeler Care",
    "Vista Anti-Fog Helmet & Visor Spray",
    "Vista Auto",
    179,
    249,
    "100 ml Mist Bottle",
    36,
    225,
    "helmet_spray",
    "Clears visor smudge, rain haze, and refreshes inner helmet lining scent.",
    [
      "helmet spray",
      "bike care",
      "auto"
    ]
  ],
  [
    "roastery",
    "Automobile Essentials",
    "Safety Mirrors",
    "360° Frameless Blind Spot Mirrors",
    "AutoCare",
    169,
    249,
    "Pair of 2 HD Convex",
    42,
    230,
    "convex_mirror",
    "Stick-on wide-angle wing mirror convex lenses eliminating blind spots.",
    [
      "blind spot mirror",
      "car mirror",
      "auto"
    ]
  ],
  [
    "roastery",
    "Automobile Essentials",
    "Two-Wheeler Gear",
    "Heavy-Duty Elastic Bungee Cargo Cords",
    "SteelStrap",
    189,
    275,
    "Pack of 2 (1.5 m Hooks)",
    38,
    210,
    "bungee_cord",
    "Reinforced braided elastic luggage & helmet tie-down straps with steel hooks.",
    [
      "bungee cord",
      "bike strap",
      "auto"
    ]
  ]
];

function buildQuickCommerceCatalog({ roasteryId, freshHubId, wellnessHubId, primaryStoreId } = {}) {
  const storeByBucket = {
    roastery: primaryStoreId || roasteryId,
    fresh: primaryStoreId || freshHubId || roasteryId,
    wellness: primaryStoreId || wellnessHubId || roasteryId,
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
