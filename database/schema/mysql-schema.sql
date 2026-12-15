/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
DROP TABLE IF EXISTS `audits`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `audits` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_id` bigint unsigned DEFAULT NULL,
  `event` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `auditable_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `auditable_id` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `old_values` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `new_values` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `url` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `ip_address` varchar(45) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_agent` varchar(1023) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `tags` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `audits_auditable_type_auditable_id_index` (`auditable_type`,`auditable_id`),
  KEY `audits_user_id_user_type_index` (`user_id`,`user_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `bac_approved_prs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bac_approved_prs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `procID` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `filepath` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `remarks` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `bac_approved_prs_procid_foreign` (`procID`),
  CONSTRAINT `bac_approved_prs_procid_foreign` FOREIGN KEY (`procID`) REFERENCES `procurements` (`procID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `bac_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bac_types` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `abbreviation` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `bac_types_abbreviation_unique` (`abbreviation`),
  UNIQUE KEY `bac_types_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `bid_schedules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bid_schedules` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `ref_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Reference number of the MopGroup',
  `mop_uid` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `uid` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ib_number` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `philgeps_posting_ref_no` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pre_proc_conference` date DEFAULT NULL,
  `ads_post_ib` date DEFAULT NULL,
  `list_invited_observers` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `obsrvr_prebid_conf` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `obsrvr_eligibility` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `obsrvr_sub_open_of_bid` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `obsrvr_bid` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `obsrvr_post_qual` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pre_bid_conf` date DEFAULT NULL,
  `eligibility_check` date DEFAULT NULL,
  `sub_open_bids` date DEFAULT NULL,
  `bid_evaluation_date` date DEFAULT NULL,
  `post_qualification_date` date DEFAULT NULL,
  `bidding_number` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bidding_result` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `resolution_number_mop` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `bidding_status`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bidding_status` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `bidding_status_name_unique` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `cache`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cache` (
  `key` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `value` mediumtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `expiration` bigint NOT NULL,
  PRIMARY KEY (`key`),
  KEY `cache_expiration_index` (`expiration`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `cache_locks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cache_locks` (
  `key` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `owner` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expiration` bigint NOT NULL,
  PRIMARY KEY (`key`),
  KEY `cache_locks_expiration_index` (`expiration`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `categories` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `category` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `category_type_id` bigint unsigned NOT NULL,
  `bac_type_id` bigint unsigned DEFAULT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `categories_slug_unique` (`slug`),
  KEY `categories_category_type_id_foreign` (`category_type_id`),
  KEY `categories_bac_type_id_foreign` (`bac_type_id`),
  CONSTRAINT `categories_bac_type_id_foreign` FOREIGN KEY (`bac_type_id`) REFERENCES `bac_types` (`id`) ON DELETE SET NULL,
  CONSTRAINT `categories_category_type_id_foreign` FOREIGN KEY (`category_type_id`) REFERENCES `category_types` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `category_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `category_types` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `category_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `category_types_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `category_venues`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `category_venues` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `category_venue` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `category_venues_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `cluster_committees`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `cluster_committees` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `clustercommittee` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cluster_committees_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `dashboards`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `dashboards` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `divisions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `divisions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `divisions` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `abbreviation` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `divisions_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `end_users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `end_users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `endusers` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `end_users_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `failed_jobs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `failed_jobs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `uuid` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `connection` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `queue` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `payload` longtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `exception` longtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `failed_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `failed_jobs_uuid_unique` (`uuid`),
  KEY `failed_jobs_connection_queue_failed_at_index` (`connection`,`queue`,`failed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `fund_classes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `fund_classes` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `fund_classes_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `fund_source_groups`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `fund_source_groups` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `fund_source_groups_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `fund_sources`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `fund_sources` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `fundsources` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `fund_source_group_id` bigint unsigned DEFAULT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `fund_sources_slug_unique` (`slug`),
  KEY `fund_sources_fund_source_group_id_foreign` (`fund_source_group_id`),
  CONSTRAINT `fund_sources_fund_source_group_id_foreign` FOREIGN KEY (`fund_source_group_id`) REFERENCES `fund_source_groups` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `job_batches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `job_batches` (
  `id` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `total_jobs` int NOT NULL,
  `pending_jobs` int NOT NULL,
  `failed_jobs` int NOT NULL,
  `failed_job_ids` longtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `options` mediumtext COLLATE utf8mb4_unicode_ci,
  `cancelled_at` int DEFAULT NULL,
  `created_at` int NOT NULL,
  `finished_at` int DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `jobs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `jobs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `queue` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `payload` longtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `attempts` smallint unsigned NOT NULL,
  `reserved_at` int unsigned DEFAULT NULL,
  `available_at` int unsigned NOT NULL,
  `created_at` int unsigned NOT NULL,
  PRIMARY KEY (`id`),
  KEY `jobs_queue_index` (`queue`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `migrations` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `migration` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `batch` int NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `mode_of_procurements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mode_of_procurements` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `modeofprocurements` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `mode_of_procurements_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `model_has_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `model_has_permissions` (
  `permission_id` bigint unsigned NOT NULL,
  `model_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `model_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`permission_id`,`model_id`,`model_type`),
  KEY `model_has_permissions_model_id_model_type_index` (`model_id`,`model_type`),
  CONSTRAINT `model_has_permissions_permission_id_foreign` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `model_has_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `model_has_roles` (
  `role_id` bigint unsigned NOT NULL,
  `model_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `model_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`role_id`,`model_id`,`model_type`),
  KEY `model_has_roles_model_id_model_type_index` (`model_id`,`model_type`),
  CONSTRAINT `model_has_roles_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `mop_group_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mop_group_items` (
  `mop_group_id` bigint unsigned NOT NULL,
  `biddable_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `biddable_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  KEY `mop_group_items_mop_group_id_foreign` (`mop_group_id`),
  KEY `mop_group_items_biddable_id_biddable_type_index` (`biddable_id`,`biddable_type`),
  CONSTRAINT `mop_group_items_mop_group_id_foreign` FOREIGN KEY (`mop_group_id`) REFERENCES `mop_groups` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `mop_group_pr_item`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mop_group_pr_item` (
  `mop_group_id` bigint unsigned NOT NULL,
  `pr_item_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`mop_group_id`,`pr_item_id`),
  KEY `mop_group_pr_item_pr_item_id_foreign` (`pr_item_id`),
  CONSTRAINT `mop_group_pr_item_mop_group_id_foreign` FOREIGN KEY (`mop_group_id`) REFERENCES `mop_groups` (`id`) ON DELETE CASCADE,
  CONSTRAINT `mop_group_pr_item_pr_item_id_foreign` FOREIGN KEY (`pr_item_id`) REFERENCES `pr_items` (`prItemID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `mop_group_procurement`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mop_group_procurement` (
  `mop_group_id` bigint unsigned NOT NULL,
  `procurement_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`mop_group_id`,`procurement_id`),
  KEY `mop_group_procurement_procurement_id_foreign` (`procurement_id`),
  CONSTRAINT `mop_group_procurement_mop_group_id_foreign` FOREIGN KEY (`mop_group_id`) REFERENCES `mop_groups` (`id`) ON DELETE CASCADE,
  CONSTRAINT `mop_group_procurement_procurement_id_foreign` FOREIGN KEY (`procurement_id`) REFERENCES `procurements` (`procID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `mop_groups`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mop_groups` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `ref_number` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `procurable_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `mop_groups_ref_number_unique` (`ref_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `mop_item`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mop_item` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `procID` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `prItemID` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `uid` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mode_of_procurement_id` bigint unsigned NOT NULL,
  `mode_order` int DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `mop_item_pritemid_foreign` (`prItemID`),
  KEY `mop_item_mode_of_procurement_id_foreign` (`mode_of_procurement_id`),
  KEY `mop_item_procid_index` (`procID`),
  CONSTRAINT `mop_item_mode_of_procurement_id_foreign` FOREIGN KEY (`mode_of_procurement_id`) REFERENCES `mode_of_procurements` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `mop_lot`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mop_lot` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `procID` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `uid` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `mode_of_procurement_id` bigint unsigned NOT NULL,
  `mode_order` int DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `mop_lot_mode_of_procurement_id_foreign` (`mode_of_procurement_id`),
  KEY `mop_lot_procid_index` (`procID`),
  KEY `mop_lot_uid_index` (`uid`),
  CONSTRAINT `mop_lot_mode_of_procurement_id_foreign` FOREIGN KEY (`mode_of_procurement_id`) REFERENCES `mode_of_procurements` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `mops`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `mops` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `mop_group_ref` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Reference number of the MopGroup',
  `procurable_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `procurable_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `mode_of_procurement_id` bigint unsigned NOT NULL,
  `original_mode_of_procurement_id` bigint unsigned DEFAULT NULL,
  `current_mode_of_procurement_id` bigint unsigned DEFAULT NULL,
  `mode_order` int unsigned NOT NULL DEFAULT '1',
  `uid` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `mops_mode_of_procurement_id_foreign` (`mode_of_procurement_id`),
  KEY `mops_procurable_type_procurable_id_index` (`procurable_type`,`procurable_id`),
  KEY `mops_original_mode_of_procurement_id_foreign` (`original_mode_of_procurement_id`),
  KEY `mops_current_mode_of_procurement_id_foreign` (`current_mode_of_procurement_id`),
  CONSTRAINT `mops_current_mode_of_procurement_id_foreign` FOREIGN KEY (`current_mode_of_procurement_id`) REFERENCES `mode_of_procurements` (`id`) ON DELETE SET NULL,
  CONSTRAINT `mops_mode_of_procurement_id_foreign` FOREIGN KEY (`mode_of_procurement_id`) REFERENCES `mode_of_procurements` (`id`) ON DELETE CASCADE,
  CONSTRAINT `mops_original_mode_of_procurement_id_foreign` FOREIGN KEY (`original_mode_of_procurement_id`) REFERENCES `mode_of_procurements` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `ntf_bid_schedules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `ntf_bid_schedules` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `ref_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Reference number of the MopGroup',
  `mop_uid` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `uid` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ib_number` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `pre_proc_conference` date DEFAULT NULL,
  `ads_post_ib` date DEFAULT NULL,
  `pre_bid_conf` date DEFAULT NULL,
  `eligibility_check` date DEFAULT NULL,
  `sub_open_bids` date DEFAULT NULL,
  `bidding_number` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ntf_no` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ntf_bidding_date` date DEFAULT NULL,
  `ntf_bidding_result` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rfq_no` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `canvass_date` date DEFAULT NULL,
  `date_returned_of_canvass` date DEFAULT NULL,
  `abstract_of_canvass_date` date DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `password_reset_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `password_reset_tokens` (
  `email` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `token` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `permissions` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `guard_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `permissions_name_guard_name_unique` (`name`,`guard_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `personal_access_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `personal_access_tokens` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `tokenable_type` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `tokenable_id` bigint unsigned NOT NULL,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `token` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `abilities` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `last_used_at` timestamp NULL DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `personal_access_tokens_token_unique` (`token`),
  KEY `personal_access_tokens_tokenable_type_tokenable_id_index` (`tokenable_type`,`tokenable_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `pmu_po`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pmu_po` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `pmu_id` bigint unsigned DEFAULT NULL,
  `ref_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `po_date_deadline` date DEFAULT NULL,
  `date_coa_stamped_received` date DEFAULT NULL,
  `date_po_receipt_by_supplier` date DEFAULT NULL,
  `po_date` date DEFAULT NULL,
  `contract_amount` decimal(15,2) DEFAULT NULL,
  `po_contract_number` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `po_contract_number_link` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ntp_link` varchar(2048) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contract_signing_date` date DEFAULT NULL,
  `notice_to_proceed_date` date DEFAULT NULL,
  `remarks` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `manual_status` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `forwarded_to_supply_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `pmu_po_pmu_id_foreign` (`pmu_id`),
  KEY `pmu_po_ref_id_foreign` (`ref_id`),
  CONSTRAINT `pmu_po_pmu_id_foreign` FOREIGN KEY (`pmu_id`) REFERENCES `pmus` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `pmus`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pmus` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `notice_of_award_number` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `date_forwarded` datetime DEFAULT NULL,
  `date_received` datetime DEFAULT NULL,
  `received_remarks` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `pmus_notice_of_award_number_unique` (`notice_of_award_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `post_procurements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `post_procurements` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `ref_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `resolution_award_number` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `resolution_award_date` date DEFAULT NULL,
  `notice_of_award_number` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notice_of_award` date DEFAULT NULL,
  `philgeps_notice_of_award_no` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `awarded_amount` decimal(15,2) DEFAULT NULL,
  `philgeps_posting_of_award` date DEFAULT NULL,
  `supplier_id` bigint unsigned DEFAULT NULL,
  `date_receipt_of_supplier_noa` date DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `post_procurements_supplier_id_foreign` (`supplier_id`),
  KEY `post_procurements_procid_index` (`ref_id`),
  CONSTRAINT `post_procurements_supplier_id_foreign` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `pr_counters`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pr_counters` (
  `year` smallint unsigned NOT NULL,
  `last_number` int unsigned NOT NULL DEFAULT '0',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `pr_item_prstage`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pr_item_prstage` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `procID` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `prItemID` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `pr_stage_id` bigint unsigned NOT NULL,
  `stage_history` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `actual_date_forwarded` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `pr_item_prstage_pritemid_foreign` (`prItemID`),
  KEY `pr_item_prstage_pr_stage_id_foreign` (`pr_stage_id`),
  KEY `pr_item_prstage_procid_index` (`procID`),
  CONSTRAINT `pr_item_prstage_pr_stage_id_foreign` FOREIGN KEY (`pr_stage_id`) REFERENCES `procurement_stages` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `pr_item_remark`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pr_item_remark` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `procID` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `prItemID` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `remarks_id` bigint unsigned DEFAULT NULL,
  `notes` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `remark_history` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `pr_item_remark_procid_foreign` (`procID`),
  KEY `pr_item_remark_pritemid_foreign` (`prItemID`),
  KEY `pr_item_remark_remarks_id_foreign` (`remarks_id`),
  CONSTRAINT `pr_item_remark_pritemid_foreign` FOREIGN KEY (`prItemID`) REFERENCES `pr_items` (`prItemID`) ON DELETE CASCADE,
  CONSTRAINT `pr_item_remark_procid_foreign` FOREIGN KEY (`procID`) REFERENCES `procurements` (`procID`) ON DELETE CASCADE,
  CONSTRAINT `pr_item_remark_remarks_id_foreign` FOREIGN KEY (`remarks_id`) REFERENCES `remarks` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `pr_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pr_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `procID` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `prItemID` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `item_no` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `amount` decimal(15,2) NOT NULL DEFAULT '0.00',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `pr_items_pritemid_unique` (`prItemID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `pr_lot_prstage`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pr_lot_prstage` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `procID` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `pr_stage_id` bigint unsigned NOT NULL,
  `stage_history` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `actual_date_forwarded` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `pr_lot_prstage_pr_stage_id_foreign` (`pr_stage_id`),
  KEY `pr_lot_prstage_procid_index` (`procID`),
  CONSTRAINT `pr_lot_prstage_pr_stage_id_foreign` FOREIGN KEY (`pr_stage_id`) REFERENCES `procurement_stages` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `pr_lot_remark`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pr_lot_remark` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `procID` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `remarks_id` bigint unsigned DEFAULT NULL,
  `notes` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `remark_history` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `pr_lot_remark_procid_foreign` (`procID`),
  KEY `pr_lot_remark_remarks_id_foreign` (`remarks_id`),
  CONSTRAINT `pr_lot_remark_procid_foreign` FOREIGN KEY (`procID`) REFERENCES `procurements` (`procID`) ON DELETE CASCADE,
  CONSTRAINT `pr_lot_remark_remarks_id_foreign` FOREIGN KEY (`remarks_id`) REFERENCES `remarks` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `pr_svps`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pr_svps` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `ref_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Reference number of the MopGroup',
  `mop_uid` char(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `uid` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `philgeps_posting_ref_no` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ads_post_ib` date DEFAULT NULL,
  `resolution_number_mop` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rfq_no` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `canvass_date` date DEFAULT NULL,
  `date_returned_of_canvass` date DEFAULT NULL,
  `abstract_of_canvass_date` date DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `procurement_stages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `procurement_stages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `procurementstage` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `procurement_stages_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `procurements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `procurements` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `procID` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `pr_number` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `procurement_type` enum('perItem','perLot') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'perLot',
  `procurement_program_project` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `date_receipt` date DEFAULT NULL,
  `dtrack_no` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `unicode` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `divisions_id` bigint unsigned DEFAULT NULL,
  `cluster_committees_id` bigint unsigned DEFAULT NULL,
  `category_id` bigint unsigned DEFAULT NULL,
  `category_type_id` bigint unsigned DEFAULT NULL,
  `bac_type_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `venue_specific_id` bigint unsigned DEFAULT NULL,
  `venue_province_huc_id` bigint unsigned DEFAULT NULL,
  `category_venue` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `end_users_id` bigint unsigned DEFAULT NULL,
  `approved_ppmp` tinyint(1) DEFAULT '0',
  `app_updated` tinyint(1) DEFAULT '0',
  `immediate_date_needed` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `date_needed` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `early_procurement` tinyint(1) DEFAULT NULL,
  `fund_source_id` bigint unsigned DEFAULT NULL,
  `expense_class` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `abc` decimal(15,2) DEFAULT NULL,
  `abc_50k` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `deleted_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `procurements_procid_unique` (`procID`),
  KEY `procurements_divisions_id_foreign` (`divisions_id`),
  KEY `procurements_cluster_committees_id_foreign` (`cluster_committees_id`),
  KEY `procurements_category_id_foreign` (`category_id`),
  KEY `procurements_venue_specific_id_foreign` (`venue_specific_id`),
  KEY `procurements_venue_province_huc_id_foreign` (`venue_province_huc_id`),
  KEY `procurements_end_users_id_foreign` (`end_users_id`),
  KEY `procurements_category_type_id_foreign` (`category_type_id`),
  KEY `procurements_fund_source_id_foreign` (`fund_source_id`),
  CONSTRAINT `procurements_category_id_foreign` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL,
  CONSTRAINT `procurements_category_type_id_foreign` FOREIGN KEY (`category_type_id`) REFERENCES `category_types` (`id`) ON DELETE SET NULL,
  CONSTRAINT `procurements_cluster_committees_id_foreign` FOREIGN KEY (`cluster_committees_id`) REFERENCES `cluster_committees` (`id`) ON DELETE SET NULL,
  CONSTRAINT `procurements_divisions_id_foreign` FOREIGN KEY (`divisions_id`) REFERENCES `divisions` (`id`) ON DELETE SET NULL,
  CONSTRAINT `procurements_end_users_id_foreign` FOREIGN KEY (`end_users_id`) REFERENCES `end_users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `procurements_fund_source_id_foreign` FOREIGN KEY (`fund_source_id`) REFERENCES `fund_sources` (`id`) ON DELETE SET NULL,
  CONSTRAINT `procurements_venue_province_huc_id_foreign` FOREIGN KEY (`venue_province_huc_id`) REFERENCES `province_hucs` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `province_hucs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `province_hucs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `province_huc` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `province_hucs_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `remarks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `remarks` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `remarks` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `remarks_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `role_has_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `role_has_permissions` (
  `permission_id` bigint unsigned NOT NULL,
  `role_id` bigint unsigned NOT NULL,
  PRIMARY KEY (`permission_id`,`role_id`),
  KEY `role_has_permissions_role_id_foreign` (`role_id`),
  CONSTRAINT `role_has_permissions_permission_id_foreign` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `role_has_permissions_role_id_foreign` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `guard_name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `roles_name_guard_name_unique` (`name`,`guard_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `schedule_for_pr`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `schedule_for_pr` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `ib_number` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Invitation to Bid No.',
  `opening_of_bids` date NOT NULL,
  `project_name` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_framework` tinyint(1) NOT NULL DEFAULT '0',
  `status_id` bigint unsigned DEFAULT NULL,
  `action_taken` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `next_bidding_schedule` date DEFAULT NULL,
  `google_drive_link` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `ABC` decimal(15,2) NOT NULL,
  `two_percent` decimal(15,2) DEFAULT NULL,
  `five_percent` decimal(15,2) DEFAULT NULL,
  `thirty_percent` decimal(15,2) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `schedule_for_pr_ib_number_unique` (`ib_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `schedule_procurement_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `schedule_procurement_items` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `schedule_for_procurement_id` bigint unsigned NOT NULL,
  `itemable_UID` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `itemable_type` enum('perItem','perLot') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `schedule_procurement_items_schedule_for_procurement_id_foreign` (`schedule_for_procurement_id`),
  CONSTRAINT `schedule_procurement_items_schedule_for_procurement_id_foreign` FOREIGN KEY (`schedule_for_procurement_id`) REFERENCES `schedule_for_pr` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sessions` (
  `id` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` bigint unsigned DEFAULT NULL,
  `ip_address` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_agent` text COLLATE utf8mb4_unicode_ci,
  `payload` longtext COLLATE utf8mb4_unicode_ci NOT NULL,
  `last_activity` int NOT NULL,
  PRIMARY KEY (`id`),
  KEY `sessions_user_id_index` (`user_id`),
  KEY `sessions_last_activity_index` (`last_activity`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `suppliers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `suppliers` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `tin` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `mobile` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `telephone` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `contact_person` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `remarks` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `suppliers_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `supplies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `supplies` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `po_contract_number` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `date_forwarded` date DEFAULT NULL,
  `date_received` date DEFAULT NULL,
  `remarks` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `supplies_po_contract_number_unique` (`po_contract_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `supply_po`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `supply_po` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `supply_id` bigint unsigned NOT NULL,
  `ref_id` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `batch_no` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `delivery_completion` date DEFAULT NULL,
  `date_received_from_end_user` datetime DEFAULT NULL,
  `soa_amount` decimal(15,2) DEFAULT NULL,
  `date_forwarded_to_budget` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `supply_po_supply_id_ref_id_unique` (`supply_id`,`ref_id`),
  CONSTRAINT `supply_po_supply_id_foreign` FOREIGN KEY (`supply_id`) REFERENCES `supplies` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `hris_id` bigint unsigned DEFAULT NULL,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email_verified_at` timestamp NULL DEFAULT NULL,
  `password` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `remember_token` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_email_unique` (`email`),
  UNIQUE KEY `users_hris_id_unique` (`hris_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `venue_specifics`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `venue_specifics` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `venue_specifics_slug_unique` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (1,'2019_12_14_000001_create_personal_access_tokens_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (2,'2025_07_29_044419_create_users_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (3,'2025_07_29_044607_create_suppliers_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (4,'2025_07_29_044725_create_remarks_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (5,'2025_07_29_045051_create_procurement_stages_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (6,'2025_07_29_045206_create_ntf_bid_schedules_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (7,'2025_07_29_045212_create_mode_of_procurements_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (8,'2025_07_29_045456_create_bid_mode_of_procurement_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (9,'2025_07_29_045641_create_fund_sources_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (10,'2025_07_29_045725_create_fund_classes_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (11,'2025_07_29_045812_create_end_users_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (12,'2025_07_29_045954_create_divisions_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (13,'2025_07_29_050418_create_cluster_committees_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (14,'2025_07_29_050540_create_category_types_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (15,'2025_07_29_050713_create_categories_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (16,'2025_07_29_050815_create_bid_schedules_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (18,'2025_07_29_051907_create_category_venues_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (19,'2025_07_29_052013_create_province_hucs_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (20,'2025_07_29_052152_create_procurements_table',1);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (21,'2025_07_29_060539_add_columns_to_venue_specifics_table',2);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (25,'2025_07_29_051243_create_venue_specifics_table',3);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (26,'2025_07_29_072530_create_bac_types_table',4);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (27,'2025_07_30_005740_add_bac_type_id_to_categories_table',5);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (35,'2025_07_31_003317_update_procurements_table_category_fields',6);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (36,'2025_07_31_005810_rename_rbac_sbac_to_bac_type_id_in_procurements_table',7);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (37,'2025_07_31_011328_change_approved_ppmp_and_app_updated_to_string_in_procurements_table',8);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (38,'2025_07_31_011912_change_date_needed_fields_to_string_in_procurements_table',9);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (39,'2025_07_31_012320_change_abc_50k_column_type_in_procurements_table',10);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (40,'2025_07_31_012630_create_bid_mode_of_procurement_table',11);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (41,'2025_07_31_013148_add_soft_deletes_to_bid_mode_of_procurement',12);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (42,'2025_07_31_013405_create_post_procurements_table',13);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (43,'2025_07_31_023540_update_procurements_table',14);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (44,'2025_07_31_030414_add_fund_source_id_to_procurements_table',15);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (48,'2025_08_04_015536_create_pr_svp_table',16);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (49,'2025_08_07_063113_add_new_fields_to_post_procurements_table',17);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (50,'2025_08_18_012706_add_resolution_number_to_pr_svps_table',18);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (51,'2025_08_19_023916_create_pr_counters_table',19);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (52,'2025_08_22_000528_create_pr_counters_table',20);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (54,'2025_09_05_015026_update_procurements_table',22);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (55,'2025_09_05_022026_rename_per_item_to_procurement_type_in_your_table_name',23);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (57,'2025_09_08_064103_create_pr_items_table',24);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (58,'2025_09_12_013950_create_pr_lot_prstage_table',25);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (59,'2025_09_12_014533_create_pr_item_prstage_table',26);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (60,'2025_09_12_023931_drop_bid_mode_of_procurements_table',27);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (61,'2025_09_12_023955_create_mop_lot_table',27);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (62,'2025_09_12_024237_create_mop_item_table',27);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (63,'2025_09_12_054405_alter_proc_i_d_to_string_in_mop_and_pr_tables',28);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (64,'2025_09_12_064842_change_pritemid_type_in_mop_items_and_pr_item_prstage',29);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (65,'2025_09_12_065955_update_moplot_and_mopitem_tables',30);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (68,'2025_09_13_072650_create_permission_tables',31);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (69,'2025_09_13_080232_create_dashboards_table',32);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (70,'2025_09_15_052958_add_hris_id_to_users_table',32);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (71,'2025_09_15_054830_make_email_and_password_nullable_in_users_table',32);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (72,'2025_09_15_060601_make_hris_id_unique',32);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (73,'2025_09_17_053255_update_uid_index_on_mop_lot_table',33);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (74,'2025_09_18_060541_add_amount_to_pr_items_table',34);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (75,'2025_10_07_015948_create_bac_approved_prs_table',35);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (76,'2025_10_14_065839_create_mops_table',36);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (77,'2025_10_14_073138_create_mop_groups_table',36);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (78,'2025_10_14_073208_create_mop_group_items_table',36);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (79,'2025_10_15_053657_create_schedule_for_procurement_table',36);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (80,'2025_10_15_054439_create_bidding_status_table',36);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (81,'2025_10_16_060246_create_schedule_for_procurement_items_table',36);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (82,'2025_10_16_062847_modify_schedule_for_pr_table',36);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (83,'2025_10_22_040135_create_mop_group_procurement_table',37);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (84,'2025_10_22_040235_create_mop_group_pr_item_table',37);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (85,'2025_10_22_052916_drop_mops_table',37);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (86,'2025_10_22_054101_add_polymorphic_mop_columns_to_mop_groups_table',37);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (87,'2025_10_27_023129_add_thirty_percent_to_schedule_for_pr_table',37);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (88,'2025_10_28_012422_create_mops_table',38);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (89,'2025_10_28_014540_remove_mode_fields_from_mop_groups_table',38);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (90,'2025_10_28_023932_add_mop_id_to_bid_schedules_table',38);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (91,'2025_10_28_024319_add_mop_id_and_drop_proc_id_from_ntf_bid_schedules_table',38);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (92,'2025_10_28_043334_add_mop_id_and_drop_proc_id_from_pr_svps_table',38);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (93,'2025_10_29_021553_remove_unique_uid_from_mops_table',38);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (94,'2025_11_05_005310_update_mops_table_add_mode_tracking_columns',38);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (95,'2025_11_05_070656_add_mop_group_ref_to_mop_and_schedules_tables',38);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (96,'2025_11_05_091731_drop_mop_id_and_fields_from_bid_tables',38);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (97,'2025_11_10_072622_create_table_pr_lot_remark',39);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (98,'2025_11_10_072716_create_table_pr_item_remark',39);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (99,'2025_11_12_073402_update_bid_and_related_tables_add_mop_uid_and_remove_modeproc',40);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (100,'2025_11_14_080506_update_post_procurement_table',40);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (101,'2025_11_18_015101_rename_mop_group_ref_to_ref_id',40);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (102,'2025_11_19_060920_rename_mop_group_ref_to_ref_id_in_post_procurements_table',40);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (103,'2025_11_21_053914_remove_unique_uid_from_ntf_bid_schedules_table',40);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (104,'2025_11_28_063230_add_notes_to_pr_lot_remark_table',40);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (105,'2025_11_28_064547_add_notes_to_pr_item_remark_table',40);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (106,'2025_11_28_065418_allow_null_remarks_id_in_pr_item_remark_table',40);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (107,'2025_11_28_065418_allow_null_remarks_id_in_pr_lot_remark_table',40);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (108,'2025_12_09_013016_add_contact_fields_to_suppliers_table',41);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (109,'2026_01_05_004346_create_audits_table',42);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (110,'2026_01_05_020012_modify_audits_table_for_string_keys',42);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (111,'2026_01_13_020315_add_notice_of_award_number_to_post_procurements_table',43);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (112,'2026_01_13_053907_update_post_procurements_table_columns',43);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (113,'2026_01_13_055725_remove_philgeps_reference_no_from_post_procurements_table',43);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (114,'2026_01_13_062643_add_fields_to_bid_schedules_table',43);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (115,'2026_01_15_054510_add_observer_fields_to_bid_schedules_table',43);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (116,'2026_01_15_065756_add_philgeps_and_ads_fields_to_pr_svps_table',43);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (117,'2026_01_16_062936_rename_columns_in_post_procurements_table',43);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (118,'2026_01_26_052824_add_observer_fields_to_pr_svps_table',43);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (119,'2026_01_28_011620_remove_observer_fields_from_pr_svps_table',43);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (120,'2026_02_01_002939_drop_bidding_date_column_from_bid_schedules_table',43);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (121,'2026_02_18_004914_create_pmus_table',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (122,'2026_02_18_100000_add_actual_date_forwarded_to_pr_lot_prstage_table',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (123,'2026_02_19_004705_add_po_contract_number_link_to_pmus_table',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (124,'2026_02_19_080614_create_pmu_po_table_and_update_pmus',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (125,'2026_02_19_081135_update_pmu_po_ref_id_to_procurements',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (126,'2026_02_19_083117_drop_ref_id_foreign_on_pmu_po',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (127,'2026_02_23_000001_add_date_receipt_of_supplier_noa_to_post_procurements_table',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (128,'2026_02_23_061123_add_po_date_to_pmu_po_table',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (129,'2026_02_24_000000_rename_po_date_add_po_date_to_pmu_po_table',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (130,'2026_02_24_000001_rename_min_po_date_to_po_date_deadline_in_pmu_po_table',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (131,'2026_02_24_020656_add_ntp_link_to_pmu_po_table',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (132,'2026_02_24_062659_add_received_fields_to_pmus_table',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (133,'2026_02_26_005415_change_date_forwarded_to_datetime_in_pmus_table',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (134,'2026_02_26_014005_change_date_received_to_datetime_in_pmus_table',44);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (135,'2026_02_26_033344_change_actual_date_forwarded_to_datetime_in_pr_lot_prstage_table',45);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (136,'2026_02_26_034642_add_actual_date_forwarded_to_pr_item_prstage_table',45);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (137,'2026_03_04_000000_add_coa_and_po_receipt_dates_to_pmu_po_table',46);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (138,'2026_03_04_052006_create_supplies_table',46);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (139,'2026_03_05_011458_add_manual_status_to_pmu_po_table',46);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (140,'2026_03_05_021518_add_po_issuance_to_pmu_po_table',46);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (141,'2026_03_05_100000_add_forwarded_to_supply_at_to_pmu_po_table',46);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (142,'2026_03_06_083950_create_supply_details_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (143,'2026_03_09_000001_create_supply_po_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (144,'2026_03_09_013737_drop_supply_details_table',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (145,'2026_03_09_015454_backfill_thirty_percent_in_schedule_for_pr',47);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (146,'2026_03_09_030516_alter_supply_po_ref_id_to_string',48);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (147,'2026_03_11_000001_create_fund_source_groups_table',48);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (148,'2026_03_11_000002_add_fund_source_group_id_to_fund_sources_table',48);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (149,'0001_01_01_000001_create_cache_table',49);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (150,'0001_01_01_000002_create_jobs_table',49);
INSERT INTO `migrations` (`id`, `migration`, `batch`) VALUES (151,'2026_12_04_000000_create_sessions_and_password_reset_tokens_tables',49);
