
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
            "email_reminder_log": {
                  Row: {
                    "at": string,"id": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"id"?: never,"user_id": string
                  }
                  Update: {
                    "at"?: string,"id"?: never,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"email_reminders": {
                  Row: {
                    "attempts": number,"claimed_at": string | null,"claimed_for": string | null,"created_at": string,"minutes_before": number,"sent_at": string | null,"task_id": string,"tz": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"claimed_at"?: string | null,"claimed_for"?: string | null,"created_at"?: string,"minutes_before": number,"sent_at"?: string | null,"task_id": string,"tz"?: string,"user_id"?: string
                  }
                  Update: {
                    "attempts"?: number,"claimed_at"?: string | null,"claimed_for"?: string | null,"created_at"?: string,"minutes_before"?: number,"sent_at"?: string | null,"task_id"?: string,"tz"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lists": {
                  Row: {
                    "archived_at": string | null,"color": string,"created_at": string,"deleted_at": string | null,"emoji": string | null,"id": string,"kind": string,"name": string,"position": number,"server_updated_at": string,"sort_mode": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"color"?: string,"created_at"?: string,"deleted_at"?: string | null,"emoji"?: string | null,"id"?: string,"kind"?: string,"name": string,"position"?: number,"server_updated_at"?: string,"sort_mode"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"color"?: string,"created_at"?: string,"deleted_at"?: string | null,"emoji"?: string | null,"id"?: string,"kind"?: string,"name"?: string,"position"?: number,"server_updated_at"?: string,"sort_mode"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notes": {
                  Row: {
                    "body": string,"calc": Json | null,"created_at": string,"deleted_at": string | null,"folder": string | null,"form": Json | null,"format": Json | null,"id": string,"locked": Json | null,"photos": Json | null,"pinned": boolean,"reminder_at": string | null,"server_updated_at": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"calc"?: Json | null,"created_at"?: string,"deleted_at"?: string | null,"folder"?: string | null,"form"?: Json | null,"format"?: Json | null,"id"?: string,"locked"?: Json | null,"photos"?: Json | null,"pinned"?: boolean,"reminder_at"?: string | null,"server_updated_at"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "body"?: string,"calc"?: Json | null,"created_at"?: string,"deleted_at"?: string | null,"folder"?: string | null,"form"?: Json | null,"format"?: Json | null,"id"?: string,"locked"?: Json | null,"photos"?: Json | null,"pinned"?: boolean,"reminder_at"?: string | null,"server_updated_at"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"photo_files": {
                  Row: {
                    "created_at": string,"id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"deletion_requested_at": string | null,"display_name": string | null,"id": string,"role": Database["public"]['Enums']["app_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"deletion_requested_at"?: string | null,"display_name"?: string | null,"id": string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"deletion_requested_at"?: string | null,"display_name"?: string | null,"id"?: string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"settings": {
                  Row: {
                    "prefs": NonNullable<Json>,"server_updated_at": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "prefs"?: NonNullable<Json>,"server_updated_at"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "prefs"?: NonNullable<Json>,"server_updated_at"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tasks": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"deleted_at": string | null,"done": boolean,"due_at": string | null,"id": string,"list_id": string,"position": number,"priority": Database["public"]['Enums']["task_priority"],"server_updated_at": string,"tag": string | null,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"done"?: boolean,"due_at"?: string | null,"id"?: string,"list_id": string,"position"?: number,"priority"?: Database["public"]['Enums']["task_priority"],"server_updated_at"?: string,"tag"?: string | null,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"done"?: boolean,"due_at"?: string | null,"id"?: string,"list_id"?: string,"position"?: number,"priority"?: Database["public"]['Enums']["task_priority"],"server_updated_at"?: string,"tag"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_list_id_user_id_fkey"
      columns: ["list_id","user_id"]
isOneToOne: false
      referencedRelation: "lists"
      referencedColumns: ["id","user_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "cancel_account_deletion":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"claim_email_reminders":
{ Args: Record<PropertyKey, never>; Returns: {
              "due_at": string,"email": string,"list_name": string,"send_at": string,"task_id": string,"title": string,"tz": string
            }[]
                           },
"claim_photo":
{ Args: { "p_id": string,"p_user": string }; Returns: string
                           },
"due_email_reminders":
{ Args: Record<PropertyKey, never>; Returns: {
              "due_at": string,"email": string,"list_name": string,"send_at": string,"task_id": string,"title": string,"tz": string,"user_id": string
            }[]
                           },
"finish_email_reminder":
{ Args: { "p_send_at": string,"p_task": string }; Returns: undefined
                           },
"forget_photos":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"kick_email_reminders":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"kick_photo_cleanup":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"purge_deleted":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"purge_deleted_accounts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"purge_email_reminders":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"request_account_deletion":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"set_user_role":
{ Args: { "new_role": Database["public"]['Enums']["app_role"],"target": string }; Returns: undefined
                           },
"unused_photos":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"user_id": string
            }[]
                           }
          }
          Enums: {
            "app_role": "user"|"admin"|"super_admin","task_priority": "low"|"normal"|"high"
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
            "app_role": ["user", "admin", "super_admin"],"task_priority": ["low", "normal", "high"]
          }
        }
} as const
