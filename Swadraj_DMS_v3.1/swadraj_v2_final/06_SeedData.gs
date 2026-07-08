/**
 * 06_SeedData.gs — All master data embedded directly.
 * NO staging sheets needed. Call SeedData.runAll() from the menu.
 *
 * SKU array format:  [sku_code, item_name, brand, category, packaging,
 *                     volume_ml, case_pack, mrp, gst_percent, hsn_code]
 * Outlet array format:[outlet_id, outlet_name, area, beat, outlet_type,
 *                      mobile, gstn, lat, lng, pincode, active]
 */

var SeedData = (function(){

/* ── Embedded SKU Master (139 SKUs from SKU_Master_Clean.csv) ── */
var SKU_DATA = [["BAIL-1000-12-020-000","Bailey Packaged Drinking Water 1ltr","Bailey","Drinking Water","Pet Bottle",1000.0,12,20.0,5,"22011010"],["BAIL-2000-06-030-001","Bailey Packaged Drinking Water 2ltr","Bailey","Drinking Water","Pet Bottle",2000.0,6,30.0,5,"22011010"],["BAIL-5000-04-060-002","Bailey Packaged Drinking Water 5ltr","Bailey","Drinking Water","Pet Bottle",5000.0,4,60.0,5,"22011010"],["BAIL-0500-24-015-003","Bailey Packaged Drinking Water 500ml","Bailey","Drinking Water","Pet Bottle",500.0,24,15.0,5,"22011010"],["BAIL-0250-24-008-004","Bailey Packaged Drinking Water 250ml","Bailey","Drinking Water","Pet Bottle",250.0,24,8.0,5,"22011010"],["BAIL-1000-12-020-005","Bailey One Premium Mineral Water 1L","Bailey One","Drinking Water","Pet Bottle",1000.0,12,20.0,5,"22011010"],["BAIL-0500-24-010-006","Bailey One Premium Mineral Water 500ml","Bailey One","Drinking Water","Pet Bottle",500.0,24,10.0,5,"22011010"],["CLUB-0300-24-015-007","Bailey Carbonated Club Soda 300ml","Club Soda","Club Soda","Pet Bottle",300.0,24,15.0,5,"22021090"],["CLUB-0750-12-030-008","Bailey Carbonated Club Soda 750ml","Club Soda","Club Soda","Pet Bottle",750.0,12,30.0,5,"22021090"],["JEER-0300-24-020-009","Bailey Jeera Masala Fizz 300ml","Jeera Masala","Carbonated","Pet Bottle",300.0,24,20.0,5,"22021090"],["MAST-0200-30-015-010","Masti Spiced Butter Milk 200ml","Masti","Buttermilk","Tetra/Carton",200.0,30,15.0,5,"4029900"],["MAST-0500-20-030-011","Masti Spiced Butter Milk 500ml","Masti","Buttermilk","Tetra/Carton",500.0,20,30.0,5,"4029900"],["MAST-1000-12-060-012","Masti Spiced Butter Milk 1ltr","Masti","Buttermilk","Tetra/Carton",1000.0,12,60.0,5,"4029900"],["FROO-0150-40-012-013","Frooti Fresh Mango Drink Tetra 150ml","Frooti","Mango Juice","Tetra/Carton",150.0,40,12.0,5,"20098030"],["APPY-0160-40-010-014","Appy Fizz Sparkling Apple Pet 160ml","Appy Fizz","Carbonated","Pet Bottle",160.0,40,10.0,5,"22021010"],["APPY-0125-40-009-015","APPY CL CP 125ML 40 PC MRP 9","APPY CLASSIC","Apple Juice","Tetra/Carton",125.0,40,9.0,5,"22029929"],["APPY-0125-50-009-016","APPY CL CP 125ML 50 PC MRP 90-MULTI","APPY CLASSIC","Apple Juice","Tetra/Carton",125.0,50,9.0,5,"22029929"],["APPY-0125-60-012-017","APPY CL CP 125ML 6X10 PC MRP 125 - GP","APPY CLASSIC","Apple Juice","Tetra/Carton",125.0,60,12.5,5,"22029929"],["APPY-0190-30-018-018","APPY CL CP 190ML 30 PC MRP 18.75","APPY CLASSIC","Apple Juice","Tetra/Carton",190.0,30,18.75,5,"22029929"],["APPY-0200-30-014-019","APPY CL CP 200ML 30 PC MRP 14","APPY CLASSIC","Apple Juice","Tetra/Carton",200.0,30,14.0,5,"22029929"],["APPY-0065-100-004-020","APPY CL MAGIC PACK 100 PC MRP 47 - MULTI","APPY CLASSIC","Apple Juice","Tetra/Carton",65.0,100,4.7,5,"22029929"],["APPY-0065-50-004-021","APPY CL MAGIC PACK 65 ML 50 PC MRP 4.7","APPY CLASSIC","Apple Juice","Tetra/Carton",65.0,50,4.7,5,"22029929"],["APPY-0065-64-004-022","APPY CL MAGIC PACK 65 ML 64 PC MRP 4.7","APPY CLASSIC","Apple Juice","Tetra/Carton",65.0,64,4.7,5,"22029929"],["APPY-1000-12-060-023","APPY FIZZ PET 1000ML 12 PC MRP 60-CB","APPY FIZZ","Carbonated","Pet Bottle",1000.0,12,60.0,5,"22021010"],["APPY-0125-40-010-024","APPY FIZZ PET 125ML 40 PC MRP 10","APPY FIZZ","Carbonated","Pet Bottle",125.0,40,10.0,5,"22021010"],["APPY-0175-40-015-025","APPY FIZZ PET 175ML 40 PC MRP 15","APPY FIZZ","Carbonated","Pet Bottle",175.0,40,15.0,5,"22021010"],["APPY-0250-30-020-026","APPY FIZZ PET 250ML 30 PC MRP 20-CB","APPY FIZZ","Carbonated","Pet Bottle",250.0,30,20.0,5,"22021010"],["APPY-0250-24-025-027","APPY FIZZ PET 250ML 4X6 PC MRP 150 - GP","APPY FIZZ","Carbonated","Pet Bottle",250.0,24,25.0,5,"22021010"],["APPY-0300-30-030-028","APPY FIZZ PET 300ML 30 PC MRP 30","APPY FIZZ","Carbonated","Pet Bottle",300.0,30,30.0,5,"22021010"],["APPY-0600-24-040-029","APPY FIZZ PET 600ML 24 PC MRP 40","APPY FIZZ","Carbonated","Pet Bottle",600.0,24,40.0,5,"22021010"],["APPY-0650-24-050-030","APPY FIZZ PET 650ML 24 PC MRP 50","APPY FIZZ","Carbonated","Pet Bottle",650.0,24,50.0,5,"22021010"],["BFIZ-0175-40-015-031","B FIZZ 2.0 PET 175ML 40 PC MRP 15","B FIZZ","Carbonated","Pet Bottle",175.0,40,15.0,5,"22021010"],["BFIZ-0250-30-020-032","B FIZZ PET 250ML 30 PC MRP 20","B FIZZ","Carbonated","Pet Bottle",250.0,30,20.0,5,"22021010"],["BFIZ-0160-40-010-033","B FIZZ PT 160ML 40 PC MRP-10-CB","B FIZZ","Carbonated","Pet Bottle",160.0,40,10.0,5,"22021010"],["FROO-0250-30-018-034","FM PT 250ML CC-30 MRP-18 - NP","FROOTI","Mango Juice","Pet Bottle",250.0,30,18.0,5,"22029929"],["FROO-0330-30-020-035","FM PT 330ML CC-30 MRP-200 - MPK","FROOTI","Mango Juice","Pet Bottle",330.0,30,20.0,5,"22029929"],["FROO-0500-24-032-036","FM PT 500ML CC-24 MRP-32","FROOTI","Mango Juice","Pet Bottle",500.0,24,32.0,5,"22029929"],["FROO-0500-24-050-037","FM PT 500ML CC-24 MRP-50 DIFF MRP","FROOTI","Mango Juice","Pet Bottle",500.0,24,50.0,5,"22029929"],["FROO-0200-30-014-038","FM TP 200ML CC-30 MRP-14 - NP","FROOTI","Mango Juice","Tetra/Carton",200.0,30,14.0,5,"22029929"],["FROO-0125-40-008-039","FROOTI CP 125ML 40 PC MRP 8","FROOTI","Mango Juice","Tetra/Carton",125.0,40,8.0,5,"22029929"],["FROO-0125-40-009-040","FROOTI CP 125ML 40 PC MRP 9","FROOTI","Mango Juice","Tetra/Carton",125.0,40,9.0,5,"22029929"],["FROO-0125-50-008-041","FROOTI CP 125ML 50 PC MRP 8","FROOTI","Mango Juice","Tetra/Carton",125.0,50,8.0,5,"22029929"],["FROO-0125-50-009-042","FROOTI CP 125ML 50 PC MRP 9","FROOTI","Mango Juice","Tetra/Carton",125.0,50,9.0,5,"22029929"],["FROO-0125-48-011-043","FROOTI CP 125ML 8X6 PC MRP 89 - GP","FROOTI","Mango Juice","Tetra/Carton",125.0,48,11.13,5,"22029929"],["FROO-0150-40-010-044","FROOTI CP 150ML 40 PC MRP 10","FROOTI","Mango Juice","Tetra/Carton",150.0,40,10.0,5,"22029929"],["FROO-0150-50-010-045","FROOTI CP 150ML 50 PC MRP 10-MULTI","FROOTI","Mango Juice","Tetra/Carton",150.0,50,10.0,5,"22029929"],["FROO-0190-30-018-046","FROOTI CP 190 ML 30 PC MRP 18.75","FROOTI","Mango Juice","Tetra/Carton",190.0,30,18.75,5,"22029929"],["FROO-0190-30-020-047","FROOTI CP 190 ML 30 PC MRP 20","FROOTI","Mango Juice","Tetra/Carton",190.0,30,20.0,5,"22029929"],["FROO-0200-30-020-048","FROOTI CP 200ML 30 PC MRP 20-MULTI","FROOTI","Mango Juice","Tetra/Carton",200.0,30,20.0,5,"22029929"],["FROO-0065-100-004-049","FROOTI MAGIC PACK 100 PC MRP 47 - MULTI","FROOTI","Mango Juice","Tetra/Carton",65.0,100,4.7,5,"22029929"],["FROO-0065-64-004-050","FROOTI MAGIC PACK 65ML 64 PC MRP 4.7","FROOTI","Mango Juice","Tetra/Carton",65.0,64,4.7,5,"22029929"],["FROO-0070-50-005-051","FROOTI MAGIC PACK 70ML 50 PC MRP 5","FROOTI","Mango Juice","Tetra/Carton",70.0,50,5.0,5,"22029929"],["FROO-0070-64-005-052","FROOTI MAGIC PACK 70ML 64 PC MRP 5","FROOTI","Mango Juice","Tetra/Carton",70.0,64,5.0,5,"22029929"],["FROO-1200-12-070-053","FROOTI PET 1200ML 12 PC MRP 70","FROOTI","Mango Juice","Pet Bottle",1200.0,12,70.0,5,"22029929"],["FROO-0125-40-008-054","FROOTI PET 125ML 40 PC MRP 8","FROOTI","Mango Juice","Pet Bottle",125.0,40,8.0,5,"22029929"],["FROO-0125-40-009-055","FROOTI PET 125ML 40 PC MRP 9","FROOTI","Mango Juice","Pet Bottle",125.0,40,9.0,5,"22029929"],["FROO-0130-40-008-056","FROOTI PET 130ML 40 PC MRP 8","FROOTI","Mango Juice","Pet Bottle",130.0,40,8.0,5,"22029929"],["FROO-1500-08-085-057","FROOTI PET 1500ML 8 PC MRP 85","FROOTI","Mango Juice","Pet Bottle",1500.0,8,85.0,5,"22029929"],["FROO-0150-40-010-058","FROOTI PET 150ML 40 PC MRP 10","FROOTI","Mango Juice","Pet Bottle",150.0,40,10.0,5,"22029929"],["FROO-0150-50-010-059","FROOTI PET 150ML 50 PC MRP 10-MULTI","FROOTI","Mango Juice","Pet Bottle",150.0,50,10.0,5,"22029929"],["FROO-1800-06-100-060","FROOTI PET 1800ML 6 PC MRP 100","FROOTI","Mango Juice","Pet Bottle",1800.0,6,100.0,5,"22029929"],["FROO-1800-06-094-061","FROOTI PET 1800ML 6 PC MRP 94","FROOTI","Mango Juice","Pet Bottle",1800.0,6,94.0,5,"22029929"],["FROO-1800-08-100-062","FROOTI PET 1800ML 8 PC MRP 100 PROMO","FROOTI","Mango Juice","Pet Bottle",1800.0,8,100.0,5,"22029929"],["FROO-1800-08-094-063","FROOTI PET 1800ML 8 PC MRP 94","FROOTI","Mango Juice","Pet Bottle",1800.0,8,94.0,5,"22029929"],["FROO-2000-06-122-064","FROOTI PET 2000ML 6 PC MRP 122","FROOTI","Mango Juice","Pet Bottle",2000.0,6,122.0,5,"22029929"],["FROO-0250-30-028-065","FROOTI PET 250ML 30 PC MRP 28","FROOTI","Mango Juice","Pet Bottle",250.0,30,28.0,5,"22029929"],["FROO-0250-30-030-066","FROOTI PET 250ML 30 PC MRP 30","FROOTI","Mango Juice","Pet Bottle",250.0,30,30.0,5,"22029929"],["FROO-0300-30-018-067","FROOTI PET 300ML 30 PC MRP 18","FROOTI","Mango Juice","Pet Bottle",300.0,30,18.0,5,"22029929"],["FROO-0400-30-030-068","FROOTI PET 400ML 30 PC MRP 30","FROOTI","Mango Juice","Pet Bottle",400.0,30,30.0,5,"22029929"],["FROO-0500-24-060-069","FROOTI PET 500ML 24 PC MRP 60","FROOTI","Mango Juice","Pet Bottle",500.0,24,60.0,5,"22029929"],["FROO-0600-24-035-070","FROOTI PET 600ML 24 PC MRP 35","FROOTI","Mango Juice","Pet Bottle",600.0,24,35.0,5,"22029929"],["FROO-0650-24-050-071","FROOTI PET 650ML 24 PC MRP 50","FROOTI","Mango Juice","Pet Bottle",650.0,24,50.0,5,"22029929"],["FROO-0060-64-004-072","FROOTI TCA 60ML 64 PC MRP 4.7","FROOTI","Mango Juice","Tetra/Carton",60.0,64,4.7,5,"22029929"],["FROO-0065-64-005-073","FROOTI TCA 65ML 64 PC MRP 5","FROOTI","Mango Juice","Tetra/Carton",65.0,64,5.0,5,"22029929"],["SMOO-0080-40-010-074","SMOODH CHOCOLATE MILK CP 80ML 1 X 40 PC MRP 10 - 5% GST","SMOODH","Chocolate","Tetra/Carton",80.0,40,10.0,5,"4029990"],["SMOO-0150-30-020-075","SMOODH CHOCOLATE MILK PET 150ML 1X30 PC MRP 20","SMOODH","Chocolate","Pet Bottle",150.0,30,20.0,5,"22029930"],["SMOO-0180-30-030-076","SMOODH CHOCOLATE MILK PET 180ML 30 PC MRP 30","SMOODH","Chocolate","Pet Bottle",180.0,30,30.0,5,"4029990"],["SMOO-0080-40-010-077","SMOODH HAZELNUT CP 80ML 1 X 40 PC MRP 10 - 5% GST","SMOODH","Hazelnut","Tetra/Carton",80.0,40,10.0,5,"4029990"],["SMOO-0150-30-020-078","SMOODH HAZELNUT MILK PET 150ML 1X30 PC MRP 20 - 5% GST","SMOODH","Hazelnut","Pet Bottle",150.0,30,20.0,5,"4029990"],["SMOO-0080-40-010-079","SMOODH KESAR BADAM MILK CP 80ML 40 PC MRP 10","SMOODH","Kesar Badam","Tetra/Carton",80.0,40,10.0,5,"4029990"],["SMOO-0150-30-020-080","SMOODH KESAR BADAM MILK PET 150ML 30 PC MRP 20","SMOODH","Kesar Badam","Pet Bottle",150.0,30,20.0,5,"4029990"],["SMOO-0180-30-030-081","SMOODH KESAR BADAM MILK PET 180ML 30 PC MRP 30","SMOODH","Kesar Badam","Pet Bottle",180.0,30,30.0,5,"4029990"],["SMOO-0090-40-010-082","SMOODH LASSI CP 90ML 1X40 PC MRP 10","SMOODH","Lassi","Tetra/Carton",90.0,40,10.0,5,"22029929"],["SMOO-0180-30-020-083","SMOODH LASSI PET 180ML 1X30 PC MRP 20","SMOODH","Lassi","Pet Bottle",180.0,30,20.0,5,"4039090"],["SMOO-0250-30-030-084","SMOODH LASSI PET 250ML 30 PC MRP 30","SMOODH","Lassi","Pet Bottle",250.0,30,30.0,5,"4039090"],["SMOO-0080-40-010-085","SMOODH TOFFEE CARAMEL CP 80ML 1 X 40 PC MRP 10 - 5% GST","SMOODH","Caramel","Tetra/Carton",80.0,40,10.0,5,"4029990"],["SMOO-0150-30-020-086","SMOODH TOFFEE CARAMEL MILK PET 150ML 1X30 PC MRP 20","SMOODH","Caramel","Pet Bottle",150.0,30,20.0,5,"22029930"],["BAIL-0250-24-008-087","BAILEY WATER PET 250ML 24 PC MRP 8","BAILEY","Drinking Water","Pet Bottle",250.0,24,8.0,5,"22011010"],["BAIL-0500-24-015-088","BAILEY WATER PET 500ML 24 PC MRP 15","BAILEY","Drinking Water","Pet Bottle",500.0,24,15.0,5,"22011010"],["BAIL-1000-12-020-089","BAILEY WATER PET 1L 12 PC MRP 20","BAILEY","Drinking Water","Pet Bottle",1000.0,12,20.0,5,"22011010"],["BAIL-2000-06-030-090","BAILEY WATER PET 2L 6 PC MRP 30","BAILEY","Drinking Water","Pet Bottle",2000.0,6,30.0,5,"22011010"],["BAIL-5000-04-060-091","BAILEY WATER PET 5L 4 PC MRP 60","BAILEY","Drinking Water","Pet Bottle",5000.0,4,60.0,5,"22011010"],["BAIL-0400-24-020-092","BAILEY ONE PET 400ML 24 PC MRP 20","BAILEY","Drinking Water","Pet Bottle",400.0,24,20.0,5,"20098030"],["BAIL-0500-24-020-093","FROOTI JEERA PET 500ML 24 PC MRP 20","BAILEY","Jeera Masala","Pet Bottle",500.0,24,20.0,5,"20098030"],["OXYG-0500-24-015-094","OXYGRETH WATER PET 500ML 24 PC MRP 15","OXYGRETH","Drinking Water","Pet Bottle",500.0,24,15.0,5,"22011010"],["OXYG-1000-12-020-095","OXYGRETH WATER PET 1L 12 PC MRP 20","OXYGRETH","Drinking Water","Pet Bottle",1000.0,12,20.0,5,"22011010"],["OXYT-0500-24-015-096","OXYTERRA WATER PET 500ML 24 PC MRP 15","OXYTERRA","Drinking Water","Pet Bottle",500.0,24,15.0,5,"22011010"],["OXYT-1000-12-020-097","OXYTERRA WATER PET 1L 12 PC MRP 20","OXYTERRA","Drinking Water","Pet Bottle",1000.0,12,20.0,5,"22011010"],["SAHY-0500-24-012-098","SAHYADRI WATER PET 500ML 24 PC MRP 12","SAHYADRI","Drinking Water","Pet Bottle",500.0,24,12.0,5,"22011010"],["SAHY-1000-12-018-099","SAHYADRI WATER PET 1L 12 PC MRP 18","SAHYADRI","Drinking Water","Pet Bottle",1000.0,12,18.0,5,"22011010"],["BISL-0500-24-012-100","VEDIKA WATER PET 500ML 24 PC MRP 12","BISLERI VEDIKA","Drinking Water","Pet Bottle",500.0,24,12.0,5,"22011010"],["BISL-1000-12-018-101","VEDIKA WATER PET 1L 12 PC MRP 18","BISLERI VEDIKA","Drinking Water","Pet Bottle",1000.0,12,18.0,5,"22011010"],["APPY-0200-30-014-102","APPY CL CP 200ML 30 PC MRP 14-MULTI","APPY CLASSIC","Apple Juice","Tetra/Carton",200.0,30,14.0,5,"22029929"],["APPY-0200-30-014-103","APPY CL CP 200ML 30 PC MRP 140-BND","APPY CLASSIC","Apple Juice","Tetra/Carton",200.0,30,14.0,5,"22029929"],["APPY-0065-100-004-104","APPY CL MAGIC PACK 65 ML 100 PC MRP 4.7","APPY CLASSIC","Apple Juice","Tetra/Carton",65.0,100,4.7,5,"22029929"],["APPY-0600-24-040-105","APPY FIZZ PET 600ML 24 PC MRP 40-CB","APPY FIZZ","Carbonated","Pet Bottle",600.0,24,40.0,5,"22021010"],["BFIZ-0250-30-020-106","B FIZZ PT 250ML 30 PC MRP-20-CB","B FIZZ","Carbonated","Pet Bottle",250.0,30,20.0,5,"22021010"],["FROO-0125-40-008-107","FROOTI CP 125ML 40 PC MRP 8-MULTI","FROOTI","Mango Juice","Tetra/Carton",125.0,40,8.0,5,"22029929"],["FROO-0125-40-009-108","FROOTI CP 125ML 40 PC MRP 90 - MS","FROOTI","Mango Juice","Tetra/Carton",125.0,40,9.0,5,"22029929"],["FROO-0125-50-008-109","FROOTI CP 125ML 50 PC MRP 8-MULTI","FROOTI","Mango Juice","Tetra/Carton",125.0,50,8.0,5,"22029929"],["FROO-0125-50-008-110","FROOTI CP 125ML 50 PC MRP 80 - MP","FROOTI","Mango Juice","Tetra/Carton",125.0,50,8.0,5,"22029929"],["FROO-0125-50-009-111","FROOTI CP 125ML 50 PC MRP 90-BND","FROOTI","Mango Juice","Tetra/Carton",125.0,50,9.0,5,"22029929"],["FROO-0125-50-009-112","FROOTI CP 125ML 50 PC MRP 90-MULTI","FROOTI","Mango Juice","Tetra/Carton",125.0,50,9.0,5,"22029929"],["FROO-0150-40-010-113","FROOTI CP 150ML 40 PC MRP 10-MULTI","FROOTI","Mango Juice","Tetra/Carton",150.0,40,10.0,5,"22029929"],["FROO-0150-40-010-114","FROOTI CP 150ML 40 PC MRP 100 - MP","FROOTI","Mango Juice","Tetra/Carton",150.0,40,10.0,5,"22029929"],["FROO-0150-50-010-115","FROOTI CP 150ML 50 PC MRP 100 - MP","FROOTI","Mango Juice","Tetra/Carton",150.0,50,10.0,5,"22029929"],["FROO-0200-30-014-116","FROOTI CP 200ML 30 PC MRP-14-MULTI","FROOTI","Mango Juice","Tetra/Carton",200.0,30,14.0,5,"22029929"],["FROO-0200-30-014-117","FROOTI CP 200ML 30 PC MRP-140-BND","FROOTI","Mango Juice","Tetra/Carton",200.0,30,14.0,5,"22029929"],["FROO-0200-30-020-118","FROOTI CP 200ML 30 PC MRP-200-MPK","FROOTI","Mango Juice","Tetra/Carton",200.0,30,20.0,5,"22029929"],["FROO-0065-100-004-119","FROOTI MAGIC PACK 65ML 100 PC MRP 4.7","FROOTI","Mango Juice","Tetra/Carton",65.0,100,4.7,5,"22029929"],["FROO-0065-64-004-120","FROOTI MAGIC PACK 65ML 64 PC MRP 4.7-MULTI","FROOTI","Mango Juice","Tetra/Carton",65.0,64,4.7,5,"22029929"],["FROO-0070-50-005-121","FROOTI MAGIC PACK 70ML 50 PC MRP 5-MULTI","FROOTI","Mango Juice","Tetra/Carton",70.0,50,5.0,5,"22029929"],["FROO-0070-64-005-122","FROOTI MAGIC PACK 70ML 64 PC MRP 5-MULTI","FROOTI","Mango Juice","Tetra/Carton",70.0,64,5.0,5,"22029929"],["FROO-1800-06-100-123","FROOTI PET 1800ML 6 PC MRP 100 PROMO","FROOTI","Mango Juice","Pet Bottle",1800.0,6,100.0,5,"22029929"],["FROO-0330-30-020-124","FROOTI PET 330ML 30 PC MRP 20","FROOTI","Mango Juice","Pet Bottle",330.0,30,20.0,5,"22029929"],["SMOO-0080-40-010-125","SMOODH CHOCOLATE MILK CP 80ML 40 PC MRP 10-MULTI","SMOODH","Chocolate","Tetra/Carton",80.0,40,10.0,5,"4029990"],["SMOO-0080-40-010-126","SMOODH CHOCOLATE MILK CP 80ML 40 PC MRP 10-MULTI TN","SMOODH","Chocolate","Tetra/Carton",80.0,40,10.0,5,"22029930"],["SMOO-0150-30-020-127","SMOODH CHOCOLATE MILK PET 150ML 1X30 PC MRP 20 - 5% GST","SMOODH","Chocolate","Pet Bottle",150.0,30,20.0,5,"4029990"],["SMOO-0080-40-010-128","SMOODH HAZELNUT CP 80ML 40 PC MRP 10-MULTI","SMOODH","Hazelnut","Tetra/Carton",80.0,40,10.0,5,"4029990"],["SMOO-0080-40-010-129","SMOODH HAZELNUT CP 80ML 40 PC MRP 10-MULTI TN","SMOODH","Hazelnut","Tetra/Carton",80.0,40,10.0,5,"22029930"],["SMOO-0080-40-010-130","SMOODH KESAR BADAM MILK CP 80ML 40 PC MRP 10 TN","SMOODH","Kesar Badam","Tetra/Carton",80.0,40,10.0,5,"22029930"],["SMOO-0080-40-010-131","SMOODH KESAR BADAM MILK CP 80ML 40 PC MRP 10-MULTI","SMOODH","Kesar Badam","Tetra/Carton",80.0,40,10.0,5,"4029990"],["SMOO-0080-40-010-132","SMOODH KESAR BADAM MILK CP 80ML 40 PC MRP 10-MULTI TN","SMOODH","Kesar Badam","Tetra/Carton",80.0,40,10.0,5,"22029930"],["SMOO-0080-40-010-133","SMOODH KESAR BADAM MILK CP 80ML 40 PC MRP 100-MPK","SMOODH","Kesar Badam","Tetra/Carton",80.0,40,10.0,5,"4029990"],["SMOO-0150-30-020-134","SMOODH KESAR BADAM MILK PET 150ML 30 PC MRP 20 TN","SMOODH","Kesar Badam","Pet Bottle",150.0,30,20.0,5,"22029930"],["SMOO-0090-40-010-135","SMOODH LASSI CP 90ML 40 PC MRP 10-MULTI","SMOODH","Lassi","Tetra/Carton",90.0,40,10.0,5,"4039090"],["SMOO-0080-40-010-136","SMOODH TOFFEE CARAMEL CP 80ML 40 PC MRP 10-MULTI","SMOODH","Caramel","Tetra/Carton",80.0,40,10.0,5,"4029990"],["SMOO-0080-40-010-137","SMOODH TOFFEE CARAMEL CP 80ML 40 PC MRP 10-MULTI TN","SMOODH","Caramel","Tetra/Carton",80.0,40,10.0,5,"22029930"],["SMOO-0150-30-020-138","SMOODH TOFFEE CARAMEL MILK PET 150ML 1X30 PC MRP 20 - 5% GST","SMOODH","Caramel","Pet Bottle",150.0,30,20.0,5,"4029990"]];

/* ── Standard Rates (from DayBook May–Jun 2026 analysis) ────── */
/* std_rate_net = most-common net rate per case from Tally DayBook  */
/* std_rate_incl computed = net × (1 + gst/100)                    */
var STD_RATES_SEED = [
  {sku:'BAIL-1000-12-020-000',db:'BAILLEY 1 LTR',net:123.81,gst:5},
  {sku:'BAIL-0500-24-015-003',db:'BAILLEY 500ML',net:171.43,gst:5},
  {sku:'BAIL-2000-06-030-001',db:'BAILLEY 2LTR',net:123.81,gst:5},
  {sku:'BAIL-0250-24-008-004',db:'BAILLEY 250ML',net:123.81,gst:5},
  {sku:'BAIL-5000-04-060-002',db:'Bailley 5Ltr',net:57.14,gst:5},
  {sku:'BAIL-1000-12-020-005',db:'BAILLEY ONE 1LTR',net:152.38,gst:5},
  {sku:'CLUB-0300-24-015-007',db:'BAILLEY SODA 300ML',net:209.52,gst:40},
  {sku:'CLUB-0750-12-030-008',db:'Bailley Soda 750ml',net:133.33,gst:40},
  {sku:'FROO-0150-40-010-044',db:'FROOTI 10-150ML40 NEW',net:440.95,gst:5},
  {sku:'FROO-0125-40-009-040',db:'FROOTI 9-125ML NEW BOTTLE',net:352.38,gst:5},
  {sku:'FROO-0125-50-009-042',db:'FM TP 125 ML CC-50 10 MRP NEW',net:333.33,gst:5},
  {sku:'FROO-0190-30-020-047',db:'FROOTI 190 - 30 MRP 20 NEW',net:400.0,gst:5},
  {sku:'FROO-0065-64-005-073',db:'FROOTI 5-65 ML NEW',net:285.71,gst:5},
  {sku:'FROO-0330-30-020-035',db:'FROOTI 330 ML 20 MRP NEW',net:528.57,gst:5},
  {sku:'FROO-0600-24-035-070',db:'FROOTI 35-600 ML NEW',net:647.62,gst:5},
  {sku:'FROO-1200-12-070-053',db:'FROOTI 70-1200 ML NEW',net:647.62,gst:5},
  {sku:'FROO-1800-06-094-061',db:'FROOTI 94-1800ML NEW',net:476.19,gst:5},
  {sku:'FROO-0400-30-030-068',db:'FROOTI PT 400-30 MRP 30 NEW',net:647.62,gst:5},
  {sku:'FROO-0650-24-050-071',db:'FROOTI PT 650-24 MRP 50 NEW',net:819.05,gst:5},
  {sku:'APPY-0160-40-010-014',db:'APPY FIZZ 10-160 MLNEW',net:264.29,gst:40},
  {sku:'APPY-0250-30-020-026',db:'APPY FIZZ 20-250ML NEW',net:364.29,gst:40},
  {sku:'APPY-0175-40-015-025',db:'APPY FIZZ 175-40 MRP 15 NEW',net:335.71,gst:40},
  {sku:'APPY-0300-30-030-028',db:'APPY FIZZ 300-30 MRP 30 NEW',net:492.86,gst:40},
  {sku:'APPY-0600-24-040-029',db:'APPY FIZZ 40-600 ML NEW',net:485.71,gst:40},
  {sku:'APPY-0650-24-050-030',db:'APPY FIZZ 650-24 MRP 50 NEW',net:614.29,gst:40},
  {sku:'APPY-1000-12-060-023',db:'APPY 70-1000 ML NEW',net:557.14,gst:40},
  {sku:'APPY-0125-40-009-015',db:'APPY CL TETRA-10-125ML',net:214.29,gst:5},
  {sku:'BFIZ-0160-40-010-033',db:'B. FIZZ 10-160ML NEW',net:264.29,gst:40},
  {sku:'BFIZ-0250-30-020-032',db:'B FIZZ 20-250ML NEW',net:396.43,gst:40},
  {sku:'SMOO-0090-40-010-082',db:'LASSI 10-90 ML NEW',net:352.38,gst:5},
  {sku:'SMOO-0180-30-020-083',db:'LASSI 20-180 ML NEW',net:485.71,gst:5},
  {sku:'SMOO-0250-30-030-084',db:'LASSI 20-250ML-30 MRP NEW',net:528.57,gst:5},
  {sku:'SMOO-0080-40-010-074',db:'SM CHOCALATE-10-80 ML NEW',net:328.57,gst:5},
  {sku:'SMOO-0150-30-020-075',db:'SM CHOCALATE PET-20-150ML NEW',net:485.71,gst:5},
  {sku:'SMOO-0180-30-030-076',db:'SM CHOCALATE 30- NEW',net:657.14,gst:5},
  {sku:'SMOO-0080-40-010-077',db:'SM HAZELUNT-10-80-ML NEW',net:328.57,gst:5},
  {sku:'SMOO-0150-30-020-078',db:'SM HAZELNUT-20-150ML NEW',net:528.57,gst:5},
  {sku:'SMOO-0080-40-010-085',db:'SM CARMALE 10-80 ML NEW',net:328.57,gst:5},
  {sku:'SMOO-0150-30-020-086',db:'SM CARMALE PET-20-150ML NEW',net:528.57,gst:5},
  {sku:'SMOO-0080-40-010-079',db:'SMOODH KS BADAM-10-80 ML NEW',net:328.57,gst:5},
  {sku:'SMOO-0150-30-020-080',db:'SMOODH KS BADAM 20-150ML NEW',net:485.71,gst:5},
  {sku:'SMOO-0180-30-030-081',db:'SMOODH KS BADAM 30-250ML NEW',net:657.14,gst:5},
  {sku:'MAST-0200-30-015-010',db:'MASTI 200ML 1 BOX-48PCS',net:171.43,gst:12},
  {sku:'MAST-0500-20-030-011',db:'MASTI 500ML-10 MRP',net:123.81,gst:12},
  {sku:'OXYT-1000-12-020-097',db:'Oxyterra 1 LTR',net:95.24,gst:5},
  {sku:'JEER-0300-24-020-009',db:'Fantasy300ml jeera',net:214.29,gst:40}
];

/* ── DayBook name → SKU code mapping (for archive import) ─── */
var DAYBOOK_MAP = [
  ['DM001','BAILLEY 1 LTR','BAIL-1000-12-020-000'],
  ['DM002','BAILLEY 500ML','BAIL-0500-24-015-003'],
  ['DM003','BAILLEY 2LTR','BAIL-2000-06-030-001'],
  ['DM004','BAILLEY 250ML','BAIL-0250-24-008-004'],
  ['DM005','Bailley 5Ltr','BAIL-5000-04-060-002'],
  ['DM006','BAILLEY ONE 1LTR','BAIL-1000-12-020-005'],
  ['DM007','BAILLEY SODA 300ML','CLUB-0300-24-015-007'],
  ['DM008','Bailley Soda 750ml','CLUB-0750-12-030-008'],
  ['DM009','FROOTI 10-150ML40 NEW','FROO-0150-40-010-044'],
  ['DM010','FROOTI 9-125ML NEW BOTTLE','FROO-0125-40-009-040'],
  ['DM011','FM TP 125 ML CC-50 10 MRP NEW','FROO-0125-50-009-042'],
  ['DM012','FROOTI 190 - 30 MRP 20 NEW','FROO-0190-30-020-047'],
  ['DM013','FROOTI 5-65 ML NEW','FROO-0065-64-005-073'],
  ['DM014','FROOTI 330 ML 20 MRP NEW','FROO-0330-30-020-035'],
  ['DM015','FROOTI 35-600 ML NEW','FROO-0600-24-035-070'],
  ['DM016','FROOTI 70-1200 ML NEW','FROO-1200-12-070-053'],
  ['DM017','FROOTI 94-1800ML NEW','FROO-1800-06-094-061'],
  ['DM018','FROOTI PT 400-30 MRP 30 NEW','FROO-0400-30-030-068'],
  ['DM019','FROOTI PT 650-24 MRP 50 NEW','FROO-0650-24-050-071'],
  ['DM020','APPY FIZZ 10-160 MLNEW','APPY-0160-40-010-014'],
  ['DM021','APPY FIZZ 20-250ML NEW','APPY-0250-30-020-026'],
  ['DM022','APPY FIZZ 175-40 MRP 15 NEW','APPY-0175-40-015-025'],
  ['DM023','APPY FIZZ 300-30 MRP 30 NEW','APPY-0300-30-030-028'],
  ['DM024','APPY FIZZ 40-600 ML NEW','APPY-0600-24-040-029'],
  ['DM025','APPY FIZZ 650-24 MRP 50 NEW','APPY-0650-24-050-030'],
  ['DM026','APPY 70-1000 ML NEW','APPY-1000-12-060-023'],
  ['DM027','APPY CL TETRA-10-125ML','APPY-0125-40-009-015'],
  ['DM028','B. FIZZ 10-160ML NEW','BFIZ-0160-40-010-033'],
  ['DM029','B FIZZ 20-250ML NEW','BFIZ-0250-30-020-032'],
  ['DM030','LASSI 10-90 ML NEW','SMOO-0090-40-010-082'],
  ['DM031','LASSI 20-180 ML NEW','SMOO-0180-30-020-083'],
  ['DM032','LASSI 20-250ML-30 MRP NEW','SMOO-0250-30-030-084'],
  ['DM033','SM CHOCALATE-10-80 ML NEW','SMOO-0080-40-010-074'],
  ['DM034','SM CHOCALATE PET-20-150ML NEW','SMOO-0150-30-020-075'],
  ['DM035','SM CHOCALATE 30- NEW','SMOO-0180-30-030-076'],
  ['DM036','SM HAZELUNT-10-80-ML NEW','SMOO-0080-40-010-077'],
  ['DM037','SM HAZELNUT-20-150ML NEW','SMOO-0150-30-020-078'],
  ['DM038','SM CARMALE 10-80 ML NEW','SMOO-0080-40-010-085'],
  ['DM039','SM CARMALE PET-20-150ML NEW','SMOO-0150-30-020-086'],
  ['DM040','SMOODH KS BADAM-10-80 ML NEW','SMOO-0080-40-010-079'],
  ['DM041','SMOODH KS BADAM 20-150ML NEW','SMOO-0150-30-020-080'],
  ['DM042','SMOODH KS BADAM 30-250ML NEW','SMOO-0180-30-030-081'],
  ['DM043','MASTI 200ML 1 BOX-48PCS','MAST-0200-30-015-010'],
  ['DM044','MASTI 500ML-10 MRP','MAST-0500-20-030-011'],
  ['DM045','Oxyterra 1 LTR','OXYT-1000-12-020-097'],
  ['DM046','Fantasy300ml jeera','JEER-0300-24-020-009']
];

/* ═══ Seed functions ════════════════════════════════════════ */

function seedSkus_(){
  var ins=0,skip=0;
  SKU_DATA.forEach(function(r){
    var code=r[0]; if(!code){skip++;return;}
    if(Repository.findByPk('SKU_MASTER',code)){skip++;return;}
    try{
      Repository.insert('SKU_MASTER',{
        sku_code:code, item_name:r[1], brand:r[2], category:r[3],
        packaging:r[4], volume_ml:r[5], case_pack:r[6], mrp:r[7],
        gst_percent:r[8], hsn_code:r[9], status:'ACTIVE'
      });
      ins++;
    }catch(e){ console.error('SKU '+code+': '+e.message); skip++; }
  });
  Repository.invalidate('SKU_MASTER');
  return {inserted:ins,skipped:skip};
}

function seedOutlets_(rows){
  /* rows = array from browser CSV parse OR embedded data */
  var ins=0,skip=0,errs=[];
  rows.forEach(function(r){
    var id=String(r[0]||'').trim(); if(!id){skip++;return;}
    if(Repository.findByPk('OUTLET_MASTER',id)){skip++;return;}
    try{
      Repository.insert('OUTLET_MASTER',{
        outlet_id:id, outlet_name:r[1]||'', area:r[2]||'', beat:r[3]||'',
        outlet_type:r[4]||'', mobile:String(r[5]||''), gstn:r[6]||'',
        city:'Pimpri-Chinchwad', state:'Maharashtra',
        lat:Number(r[7]||0), lng:Number(r[8]||0),
        pincode:String(r[9]||''),
        credit_limit:0,
        active:r[10]!==false && r[10]!=='FALSE' && r[10]!==0
      });
      ins++;
    }catch(e){ errs.push(id+': '+e.message); }
  });
  Repository.invalidate('OUTLET_MASTER');
  return {inserted:ins,skipped:skip,errors:errs.slice(0,5)};
}

function seedDaybookMap_(){
  var existing={};
  Repository.readAll('DAYBOOK_MAP').forEach(function(r){ existing[r.map_id]=true; });
  var toInsert=DAYBOOK_MAP.filter(function(r){ return !existing[r[0]]; })
    .map(function(r){ return {map_id:r[0],daybook_name:r[1],sku_code:r[2]}; });
  if(toInsert.length) Repository.insertMany('DAYBOOK_MAP',toInsert);
  return toInsert.length;
}

function seedRates_(){
  return StdRateService.bulkSeed(STD_RATES_SEED.map(function(r){
    return {sku_code:r.sku,daybook_name:r.db,std_rate_net:r.net,gst_pct:r.gst};
  }));
}

/**
 * runAll() — seeds SKUs, DayBook map, and standard rates from embedded data.
 * Outlets are imported via the UI (CSV upload) to handle 1355 outlets efficiently.
 */
function runAll(){
  var skuR = seedSkus_();
  var mapR = seedDaybookMap_();
  var ratR = seedRates_();
  return { skus:skuR.inserted, skusSkipped:skuR.skipped,
           outlets:0, mapRows:mapR, rates:ratR.inserted };
}

/** Called from api_importOutlets — handles browser-parsed outlet CSV rows */
function seedOutletsFromRows(rows){ return seedOutlets_(rows); }

return { runAll:runAll, seedOutletsFromRows:seedOutletsFromRows };
})();
