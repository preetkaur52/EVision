from typing import Optional
from pydantic import BaseModel, Field


class PredictRequest(BaseModel):
    month: int = Field(..., description="1 for January (winter) or 7 for July (summer)")
    hour: int = Field(..., ge=0, le=23, description="Hour of day (0-23)")
    day_of_week: int = Field(
        2,
        ge=1,
        le=7,
        description="Spark dayofweek: 1=Sunday, 2=Monday, ..., 7=Saturday",
    )
    lag_1h_sessions: Optional[float] = Field(
        None, ge=0, description="Optional previous hour demand override"
    )
    lag_24h_sessions: Optional[float] = Field(
        None, ge=0, description="Optional same-hour-yesterday demand override"
    )
