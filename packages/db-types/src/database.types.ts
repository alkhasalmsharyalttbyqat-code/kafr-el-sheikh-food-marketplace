
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "addresses": {
                  Row: {
                    "address_text": string,"city_id": string,"created_at": string,"details": string | null,"id": string,"is_default": boolean,"label": string,"updated_at": string,"user_id": string,"zone_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_text": string,"city_id": string,"created_at"?: string,"details"?: string | null,"id"?: string,"is_default"?: boolean,"label": string,"updated_at"?: string,"user_id": string,"zone_id": string
                  }
                  Update: {
                    "address_text"?: string,"city_id"?: string,"created_at"?: string,"details"?: string | null,"id"?: string,"is_default"?: boolean,"label"?: string,"updated_at"?: string,"user_id"?: string,"zone_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "addresses_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "addresses_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "addresses_zone_id_fkey"
      columns: ["zone_id"]
isOneToOne: false
      referencedRelation: "coverage_zones"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"after": Json | null,"before": Json | null,"city_id": string | null,"created_at": string,"entity_id": string | null,"entity_type": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"city_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"id"?: string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"after"?: Json | null,"before"?: Json | null,"city_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "audit_log_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"cities": {
                  Row: {
                    "code": string,"created_at": string,"currency": string,"governorate_id": string | null,"id": string,"is_active": boolean,"name_ar": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"currency"?: string,"governorate_id"?: string | null,"id"?: string,"is_active"?: boolean,"name_ar": string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"currency"?: string,"governorate_id"?: string | null,"id"?: string,"is_active"?: boolean,"name_ar"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cities_governorate_id_fkey"
      columns: ["governorate_id"]
isOneToOne: false
      referencedRelation: "governorates"
      referencedColumns: ["id"]
    }
                  ]
                },"consent_log": {
                  Row: {
                    "created_at": string,"granted_at": string,"id": string,"ip_hash": string | null,"order_id": string | null,"revoked_at": string | null,"scope": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"granted_at"?: string,"id"?: string,"ip_hash"?: string | null,"order_id"?: string | null,"revoked_at"?: string | null,"scope": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"granted_at"?: string,"id"?: string,"ip_hash"?: string | null,"order_id"?: string | null,"revoked_at"?: string | null,"scope"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "consent_log_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consent_log_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"coupon_redemptions": {
                  Row: {
                    "coupon_id": string,"created_at": string,"id": string,"order_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coupon_id": string,"created_at"?: string,"id"?: string,"order_id": string,"user_id": string
                  }
                  Update: {
                    "coupon_id"?: string,"created_at"?: string,"id"?: string,"order_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupon_redemptions_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"coupons": {
                  Row: {
                    "city_id": string,"code": string,"created_at": string,"ends_at": string | null,"id": string,"is_active": boolean,"max_discount_piastres": number | null,"min_order_piastres": number,"restaurant_id": string | null,"starts_at": string,"type": string,"updated_at": string,"usage_limit_per_user": number | null,"usage_limit_total": number | null,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "city_id": string,"code": string,"created_at"?: string,"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"max_discount_piastres"?: number | null,"min_order_piastres"?: number,"restaurant_id"?: string | null,"starts_at"?: string,"type": string,"updated_at"?: string,"usage_limit_per_user"?: number | null,"usage_limit_total"?: number | null,"value": number
                  }
                  Update: {
                    "city_id"?: string,"code"?: string,"created_at"?: string,"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"max_discount_piastres"?: number | null,"min_order_piastres"?: number,"restaurant_id"?: string | null,"starts_at"?: string,"type"?: string,"updated_at"?: string,"usage_limit_per_user"?: number | null,"usage_limit_total"?: number | null,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupons_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupons_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    }
                  ]
                },"coverage_zones": {
                  Row: {
                    "boundary": unknown,"city_id": string,"created_at": string,"delivery_fee_piastres": number,"eta_max_minutes": number,"eta_min_minutes": number,"id": string,"is_active": boolean,"min_order_piastres": number,"name_ar": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "boundary"?: unknown,"city_id": string,"created_at"?: string,"delivery_fee_piastres"?: number,"eta_max_minutes"?: number,"eta_min_minutes"?: number,"id"?: string,"is_active"?: boolean,"min_order_piastres"?: number,"name_ar": string,"updated_at"?: string
                  }
                  Update: {
                    "boundary"?: unknown,"city_id"?: string,"created_at"?: string,"delivery_fee_piastres"?: number,"eta_max_minutes"?: number,"eta_min_minutes"?: number,"id"?: string,"is_active"?: boolean,"min_order_piastres"?: number,"name_ar"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coverage_zones_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"device_tokens": {
                  Row: {
                    "created_at": string,"id": string,"last_seen_at": string,"platform": string,"token": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"last_seen_at"?: string,"platform": string,"token": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"last_seen_at"?: string,"platform"?: string,"token"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "device_tokens_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"driver_location_shares": {
                  Row: {
                    "consented_at": string,"created_at": string,"driver_member_id": string,"expires_at": string,"id": string,"order_id": string,"restaurant_id": string,"revoked_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "consented_at"?: string,"created_at"?: string,"driver_member_id": string,"expires_at": string,"id"?: string,"order_id": string,"restaurant_id": string,"revoked_at"?: string | null
                  }
                  Update: {
                    "consented_at"?: string,"created_at"?: string,"driver_member_id"?: string,"expires_at"?: string,"id"?: string,"order_id"?: string,"restaurant_id"?: string,"revoked_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "driver_location_shares_driver_member_id_fkey"
      columns: ["driver_member_id"]
isOneToOne: false
      referencedRelation: "restaurant_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "driver_location_shares_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "driver_location_shares_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    }
                  ]
                },"favorites": {
                  Row: {
                    "created_at": string,"restaurant_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"restaurant_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"restaurant_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "favorites_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "favorites_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"governorates": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"is_active": boolean,"name_ar": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name_ar": string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name_ar"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"menu_categories": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name_ar": string,"restaurant_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name_ar": string,"restaurant_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name_ar"?: string,"restaurant_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "menu_categories_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    }
                  ]
                },"menu_items": {
                  Row: {
                    "category_id": string,"created_at": string,"description_ar": string | null,"id": string,"image_url": string | null,"is_active": boolean,"is_available": boolean,"name_ar": string,"price_piastres": number,"restaurant_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"description_ar"?: string | null,"id"?: string,"image_url"?: string | null,"is_active"?: boolean,"is_available"?: boolean,"name_ar": string,"price_piastres": number,"restaurant_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"description_ar"?: string | null,"id"?: string,"image_url"?: string | null,"is_active"?: boolean,"is_available"?: boolean,"name_ar"?: string,"price_piastres"?: number,"restaurant_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "menu_items_category_same_restaurant"
      columns: ["category_id","restaurant_id"]
isOneToOne: false
      referencedRelation: "menu_categories"
      referencedColumns: ["id","restaurant_id"]
    },{
      foreignKeyName: "menu_items_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body_ar": string,"created_at": string,"id": string,"payload": NonNullable<Json>,"read_at": string | null,"title_ar": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body_ar": string,"created_at"?: string,"id"?: string,"payload"?: NonNullable<Json>,"read_at"?: string | null,"title_ar": string,"type": string,"user_id": string
                  }
                  Update: {
                    "body_ar"?: string,"created_at"?: string,"id"?: string,"payload"?: NonNullable<Json>,"read_at"?: string | null,"title_ar"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"option_choices": {
                  Row: {
                    "created_at": string,"group_id": string,"id": string,"is_available": boolean,"name_ar": string,"price_delta_piastres": number,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"group_id": string,"id"?: string,"is_available"?: boolean,"name_ar": string,"price_delta_piastres"?: number,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"group_id"?: string,"id"?: string,"is_available"?: boolean,"name_ar"?: string,"price_delta_piastres"?: number,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "option_choices_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "option_groups"
      referencedColumns: ["id"]
    }
                  ]
                },"option_groups": {
                  Row: {
                    "created_at": string,"id": string,"is_required": boolean,"max_select": number,"menu_item_id": string,"min_select": number,"name_ar": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_required"?: boolean,"max_select"?: number,"menu_item_id": string,"min_select"?: number,"name_ar": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_required"?: boolean,"max_select"?: number,"menu_item_id"?: string,"min_select"?: number,"name_ar"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "option_groups_menu_item_id_fkey"
      columns: ["menu_item_id"]
isOneToOne: false
      referencedRelation: "menu_items"
      referencedColumns: ["id"]
    }
                  ]
                },"order_item_options": {
                  Row: {
                    "created_at": string,"id": string,"name_snapshot": string,"option_choice_id": string | null,"order_item_id": string,"price_delta_piastres": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name_snapshot": string,"option_choice_id"?: string | null,"order_item_id": string,"price_delta_piastres"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name_snapshot"?: string,"option_choice_id"?: string | null,"order_item_id"?: string,"price_delta_piastres"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_item_options_option_choice_id_fkey"
      columns: ["option_choice_id"]
isOneToOne: false
      referencedRelation: "option_choices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_item_options_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "created_at": string,"id": string,"line_total_piastres": number,"menu_item_id": string | null,"name_snapshot": string,"options_delta_piastres": number,"order_id": string,"quantity": number,"unit_price_piastres": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"line_total_piastres": number,"menu_item_id"?: string | null,"name_snapshot": string,"options_delta_piastres"?: number,"order_id": string,"quantity": number,"unit_price_piastres": number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"line_total_piastres"?: number,"menu_item_id"?: string | null,"name_snapshot"?: string,"options_delta_piastres"?: number,"order_id"?: string,"quantity"?: number,"unit_price_piastres"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_menu_item_id_fkey"
      columns: ["menu_item_id"]
isOneToOne: false
      referencedRelation: "menu_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_location_shares": {
                  Row: {
                    "consented_at": string,"created_at": string,"customer_id": string,"expires_at": string,"id": string,"order_id": string,"restaurant_id": string,"revoked_at": string | null,"shared_lat": number | null,"shared_lng": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "consented_at"?: string,"created_at"?: string,"customer_id": string,"expires_at": string,"id"?: string,"order_id": string,"restaurant_id": string,"revoked_at"?: string | null,"shared_lat"?: number | null,"shared_lng"?: number | null
                  }
                  Update: {
                    "consented_at"?: string,"created_at"?: string,"customer_id"?: string,"expires_at"?: string,"id"?: string,"order_id"?: string,"restaurant_id"?: string,"revoked_at"?: string | null,"shared_lat"?: number | null,"shared_lng"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_location_shares_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_location_shares_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_location_shares_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    }
                  ]
                },"order_status_history": {
                  Row: {
                    "changed_by": string | null,"created_at": string,"from_status": string | null,"id": string,"note": string | null,"order_id": string,"to_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_by"?: string | null,"created_at"?: string,"from_status"?: string | null,"id"?: string,"note"?: string | null,"order_id": string,"to_status": string
                  }
                  Update: {
                    "changed_by"?: string | null,"created_at"?: string,"from_status"?: string | null,"id"?: string,"note"?: string | null,"order_id"?: string,"to_status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_status_history_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_status_history_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "address_snapshot": NonNullable<Json>,"cancellation_reason": string | null,"cancelled_at": string | null,"city_id": string,"confirmed_at": string | null,"coupon_id": string | null,"created_at": string,"customer_id": string,"customer_note": string | null,"delivered_at": string | null,"delivery_fee_piastres": number,"discount_piastres": number,"fulfillment_type": string,"id": string,"idempotency_key": string | null,"order_number": string,"payment_method": string,"placed_at": string,"restaurant_id": string,"status": string,"subtotal_piastres": number,"total_piastres": number,"updated_at": string,"zone_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_snapshot": NonNullable<Json>,"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"city_id": string,"confirmed_at"?: string | null,"coupon_id"?: string | null,"created_at"?: string,"customer_id": string,"customer_note"?: string | null,"delivered_at"?: string | null,"delivery_fee_piastres"?: number,"discount_piastres"?: number,"fulfillment_type"?: string,"id"?: string,"idempotency_key"?: string | null,"order_number"?: string,"payment_method"?: string,"placed_at"?: string,"restaurant_id": string,"status"?: string,"subtotal_piastres": number,"total_piastres": number,"updated_at"?: string,"zone_id": string
                  }
                  Update: {
                    "address_snapshot"?: NonNullable<Json>,"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"city_id"?: string,"confirmed_at"?: string | null,"coupon_id"?: string | null,"created_at"?: string,"customer_id"?: string,"customer_note"?: string | null,"delivered_at"?: string | null,"delivery_fee_piastres"?: number,"discount_piastres"?: number,"fulfillment_type"?: string,"id"?: string,"idempotency_key"?: string | null,"order_number"?: string,"payment_method"?: string,"placed_at"?: string,"restaurant_id"?: string,"status"?: string,"subtotal_piastres"?: number,"total_piastres"?: number,"updated_at"?: string,"zone_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_zone_id_fkey"
      columns: ["zone_id"]
isOneToOne: false
      referencedRelation: "coverage_zones"
      referencedColumns: ["id"]
    }
                  ]
                },"outbox_events": {
                  Row: {
                    "attempts": number,"available_at": string,"created_at": string,"id": string,"last_error": string | null,"payload": NonNullable<Json>,"processed_at": string | null,"status": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"available_at"?: string,"created_at"?: string,"id"?: string,"last_error"?: string | null,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"status"?: string,"type": string
                  }
                  Update: {
                    "attempts"?: number,"available_at"?: string,"created_at"?: string,"id"?: string,"last_error"?: string | null,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"status"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string | null,"id": string,"is_blocked": boolean,"phone": string | null,"preferred_city_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id": string,"is_blocked"?: boolean,"phone"?: string | null,"preferred_city_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id"?: string,"is_blocked"?: boolean,"phone"?: string | null,"preferred_city_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_preferred_city_id_fkey"
      columns: ["preferred_city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"promotions": {
                  Row: {
                    "banner_url": string | null,"created_at": string,"description_ar": string | null,"discount_type": string,"ends_at": string | null,"id": string,"is_active": boolean,"restaurant_id": string,"starts_at": string,"title_ar": string,"updated_at": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "banner_url"?: string | null,"created_at"?: string,"description_ar"?: string | null,"discount_type": string,"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"restaurant_id": string,"starts_at"?: string,"title_ar": string,"updated_at"?: string,"value": number
                  }
                  Update: {
                    "banner_url"?: string | null,"created_at"?: string,"description_ar"?: string | null,"discount_type"?: string,"ends_at"?: string | null,"id"?: string,"is_active"?: boolean,"restaurant_id"?: string,"starts_at"?: string,"title_ar"?: string,"updated_at"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "promotions_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    }
                  ]
                },"restaurant_applications": {
                  Row: {
                    "address_text": string,"applicant_id": string,"city_id": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"description_ar": string | null,"id": string,"phone": string,"restaurant_id": string | null,"restaurant_name_ar": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_text": string,"applicant_id": string,"city_id": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"description_ar"?: string | null,"id"?: string,"phone": string,"restaurant_id"?: string | null,"restaurant_name_ar": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "address_text"?: string,"applicant_id"?: string,"city_id"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"description_ar"?: string | null,"id"?: string,"phone"?: string,"restaurant_id"?: string | null,"restaurant_name_ar"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "restaurant_applications_applicant_id_fkey"
      columns: ["applicant_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "restaurant_applications_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "restaurant_applications_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "restaurant_applications_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    }
                  ]
                },"restaurant_delivery_zones": {
                  Row: {
                    "created_at": string,"delivery_fee_piastres": number,"eta_minutes": number,"min_order_piastres": number,"restaurant_id": string,"updated_at": string,"zone_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"delivery_fee_piastres"?: number,"eta_minutes"?: number,"min_order_piastres"?: number,"restaurant_id": string,"updated_at"?: string,"zone_id": string
                  }
                  Update: {
                    "created_at"?: string,"delivery_fee_piastres"?: number,"eta_minutes"?: number,"min_order_piastres"?: number,"restaurant_id"?: string,"updated_at"?: string,"zone_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "restaurant_delivery_zones_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "restaurant_delivery_zones_zone_id_fkey"
      columns: ["zone_id"]
isOneToOne: false
      referencedRelation: "coverage_zones"
      referencedColumns: ["id"]
    }
                  ]
                },"restaurant_hours": {
                  Row: {
                    "close_time": string | null,"created_at": string,"day_of_week": number,"id": string,"is_closed": boolean,"open_time": string | null,"restaurant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "close_time"?: string | null,"created_at"?: string,"day_of_week": number,"id"?: string,"is_closed"?: boolean,"open_time"?: string | null,"restaurant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "close_time"?: string | null,"created_at"?: string,"day_of_week"?: number,"id"?: string,"is_closed"?: boolean,"open_time"?: string | null,"restaurant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "restaurant_hours_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    }
                  ]
                },"restaurant_invites": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"created_by": string | null,"email": string,"expires_at": string,"id": string,"restaurant_id": string,"role": string,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"email": string,"expires_at": string,"id"?: string,"restaurant_id": string,"role": string,"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"email"?: string,"expires_at"?: string,"id"?: string,"restaurant_id"?: string,"role"?: string,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "restaurant_invites_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "restaurant_invites_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    }
                  ]
                },"restaurant_members": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"restaurant_id": string,"role": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"restaurant_id": string,"role": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"restaurant_id"?: string,"role"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "restaurant_members_restaurant_id_fkey"
      columns: ["restaurant_id"]
isOneToOne: false
      referencedRelation: "restaurants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "restaurant_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"restaurants": {
                  Row: {
                    "address_text": string | null,"avg_prep_minutes": number,"city_id": string,"cover_url": string | null,"created_at": string,"deleted_at": string | null,"description_ar": string | null,"id": string,"is_accepting_orders": boolean,"location": unknown,"logo_url": string | null,"min_order_piastres": number,"name_ar": string,"phone": string | null,"rating_avg": number,"rating_count": number,"slug": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_text"?: string | null,"avg_prep_minutes"?: number,"city_id": string,"cover_url"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description_ar"?: string | null,"id"?: string,"is_accepting_orders"?: boolean,"location"?: unknown,"logo_url"?: string | null,"min_order_piastres"?: number,"name_ar": string,"phone"?: string | null,"rating_avg"?: number,"rating_count"?: number,"slug": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "address_text"?: string | null,"avg_prep_minutes"?: number,"city_id"?: string,"cover_url"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"description_ar"?: string | null,"id"?: string,"is_accepting_orders"?: boolean,"location"?: unknown,"logo_url"?: string | null,"min_order_piastres"?: number,"name_ar"?: string,"phone"?: string | null,"rating_avg"?: number,"rating_count"?: number,"slug"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "restaurants_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    }
                  ]
                },"settings": {
                  Row: {
                    "city_id": string | null,"created_at": string,"id": string,"key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "city_id"?: string | null,"created_at"?: string,"id"?: string,"key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "city_id"?: string | null,"created_at"?: string,"id"?: string,"key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "settings_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"usage_snapshots": {
                  Row: {
                    "captured_on": string,"created_at": string,"id": string,"metric": string,"threshold_pct": number | null,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "captured_on"?: string,"created_at"?: string,"id"?: string,"metric": string,"threshold_pct"?: number | null,"value": number
                  }
                  Update: {
                    "captured_on"?: string,"created_at"?: string,"id"?: string,"metric"?: string,"threshold_pct"?: number | null,"value"?: number
                  }
                  Relationships: [
                    
                  ]
                },"user_platform_roles": {
                  Row: {
                    "city_id": string | null,"created_at": string,"id": string,"role": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city_id"?: string | null,"created_at"?: string,"id"?: string,"role": string,"user_id": string
                  }
                  Update: {
                    "city_id"?: string | null,"created_at"?: string,"id"?: string,"role"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_platform_roles_city_id_fkey"
      columns: ["city_id"]
isOneToOne: false
      referencedRelation: "cities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "user_platform_roles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_restaurant_invite":
{ Args: { "p_token": string }; Returns: Json
                           },
"admin_approve_restaurant":
{ Args: { "p_approve": boolean,"p_note"?: string,"p_restaurant": string }; Returns: Json
                           },
"admin_city_stats":
{ Args: { "p_city": string,"p_days"?: number }; Returns: Json
                           },
"admin_grant_role":
{ Args: { "p_city": string,"p_role": string,"p_user": string }; Returns: Json
                           },
"admin_review_restaurant_application":
{ Args: { "p_application": string,"p_approve": boolean,"p_note"?: string }; Returns: Json
                           },
"admin_revoke_role":
{ Args: { "p_city"?: string,"p_role": string,"p_user": string }; Returns: Json
                           },
"admin_save_coupon":
{ Args: { "p_city": string,"p_code": string,"p_coupon": string,"p_ends_at"?: string,"p_is_active"?: boolean,"p_max_discount_piastres"?: number,"p_min_order_piastres"?: number,"p_starts_at"?: string,"p_type": string,"p_usage_limit_per_user"?: number,"p_usage_limit_total"?: number,"p_value": number }; Returns: Json
                           },
"admin_save_zone":
{ Args: { "p_boundary_geojson"?: Json,"p_city": string,"p_eta_max_minutes": number,"p_eta_min_minutes": number,"p_fee_piastres": number,"p_is_active"?: boolean,"p_min_order_piastres": number,"p_name_ar": string,"p_zone": string }; Returns: Json
                           },
"admin_set_blocked":
{ Args: { "p_blocked": boolean,"p_user": string }; Returns: Json
                           },
"admin_set_city_active":
{ Args: { "p_active": boolean,"p_city": string }; Returns: Json
                           },
"admin_set_coupon_active":
{ Args: { "p_active": boolean,"p_coupon": string }; Returns: Json
                           },
"admin_set_setting":
{ Args: { "p_city": string,"p_key": string,"p_value": Json }; Returns: Json
                           },
"admin_set_zone_active":
{ Args: { "p_active": boolean,"p_zone": string }; Returns: Json
                           },
"admin_usage_snapshots":
{ Args: { "p_limit"?: number }; Returns: Json
                           },
"cancel_order":
{ Args: { "p_order": string,"p_reason": string }; Returns: Json
                           },
"get_public_restaurant":
{ Args: { "p_slug": string }; Returns: Json
                           },
"list_city_restaurants":
{ Args: { "p_city": string,"p_cursor"?: string,"p_limit"?: number,"p_zone"?: string }; Returns: {
              "avg_prep_minutes": number,"cover_url": string,"delivery_fee_piastres": number,"description_ar": string,"eta_minutes": number,"has_schedule": boolean,"id": string,"is_accepting_orders": boolean,"is_open_now": boolean,"logo_url": string,"min_order_piastres": number,"name_ar": string,"next_cursor": string,"rating_avg": number,"rating_count": number,"slug": string,"zone_min_order_piastres": number
            }[]
                           },
"list_public_locations":
{ Args: Record<PropertyKey, never>; Returns: {
              "city_code": string,"city_currency": string,"city_id": string,"city_name_ar": string,"city_timezone": string,"delivery_fee_piastres": number,"eta_max_minutes": number,"eta_min_minutes": number,"governorate_code": string,"governorate_id": string,"governorate_name_ar": string,"min_order_piastres": number,"zone_id": string,"zone_name_ar": string
            }[]
                           },
"order_contact":
{ Args: { "p_order": string }; Returns: Json
                           },
"place_order":
{ Args: { "p_idem": string,"p_payload": Json }; Returns: Json
                           },
"search_catalog":
{ Args: { "p_city_id"?: string,"p_cursor"?: string,"p_limit"?: number,"p_query": string }; Returns: {
              "id": string,"image_url": string,"kind": string,"name_ar": string,"next_cursor": string,"price_piastres": number,"restaurant_id": string,"restaurant_slug": string,"score": number,"subtitle_ar": string
            }[]
                           },
"set_restaurant_accepting":
{ Args: { "p_accepting": boolean,"p_restaurant": string }; Returns: Json
                           },
"submit_restaurant_application":
{ Args: { "p_payload": Json }; Returns: Json
                           },
"tg_actor_profile_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"update_order_status":
{ Args: { "p_note"?: string,"p_order": string,"p_status": string }; Returns: Json
                           },
"validate_coupon":
{ Args: { "p_code": string,"p_restaurant": string,"p_subtotal": number }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
