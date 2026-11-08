using System.ComponentModel.DataAnnotations;

namespace PokerNight.Api.Contracts;

public record CreateGroupRequest
(
    [Required, MaxLength(50)] string Name,
    [Range(typeof(decimal), "10", "10000")] decimal DefaultBuyIn,
    [Range(0, 50)] int? DefaultMaxRefills,
    [AllowedValues("UYU", "USD")] string DefaultCurrency = "UYU"
);